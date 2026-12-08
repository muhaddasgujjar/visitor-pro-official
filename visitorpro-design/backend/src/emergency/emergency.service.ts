/**
 * Emergency roll call (B4): start, the roll call of everyone on site, mark safe (offline marks sync
 * later: the newest mark by its time wins, and a mark for an ended emergency is refused), alert
 * security, and end with a summary.
 *
 * The roll call is everyone on site now (as the mock): a visitor checked in during the emergency
 * appears, one checked out leaves it. One emergency at a time per organization (a unique index).
 */
import { Body, Controller, Get, HttpCode, Inject, Injectable, Post } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { z } from 'zod';

import { AlertsService } from '../alerts/alerts.service';
import { Push } from '../alerts/push';
import { OrgScoped, Requires } from '../common/decorators';
import { writeAudit } from '../common/audit';
import { AppError, err } from '../common/errors';
import { firstName, iso, parse } from '../common/http';
import { DbService, isUuid, type Tx } from '../db/db.service';
import { localTime, VisitsService } from '../visits/visits.service';
import { filterWhere, findVisits, newestFirst } from '../visits/visits.sql';

export type RollCallEntry = {
  visitId: string;
  name: string;
  company: string;
  hostName: string | null;
  safe: boolean;
  markedByName: string | null;
  markedAt: string | null;
};

export type RollCall = {
  eventId: string;
  startedAt: string;
  startedByName: string;
  endedAt: string | null;
  entries: RollCallEntry[];
  syncedAt: string;
};

type Event = { id: string; startedAt: Date; startedByName: string; endedAt: Date | null };

const markInput = z.object({
  visitId: z.string().max(60).optional(),
  safe: z.boolean().optional(),
  eventId: z.string().max(60).optional(),
  at: z.string().max(40).optional(),
});

const noEmergency = () => err.notFound('No emergency in progress');

@Injectable()
export class EmergencyService {
  constructor(
    @Inject(DbService) private readonly db: DbService,
    @Inject(AlertsService) private readonly alerts: AlertsService,
    @Inject(Push) private readonly push: Push,
    @Inject(VisitsService) private readonly visits: VisitsService,
  ) {}

  /** For the banner every member's home screen polls. */
  async status() {
    const { orgId, tx } = this.db.orgCtx();
    const ev = await this.active(tx, orgId);
    if (!ev) return { active: false, eventId: null, startedAt: null, startedByName: null, accounted: 0, total: 0 };
    const rc = await this.rollCall(tx, orgId, ev);
    return { active: true, eventId: ev.id, startedAt: ev.startedAt.toISOString(), startedByName: ev.startedByName, accounted: rc.entries.filter((e) => e.safe).length, total: rc.entries.length };
  }

  /** Starts an emergency, or returns the one already running (two guards pressing at once start one). */
  async start(): Promise<RollCall> {
    const { orgId, tx, userId } = this.db.orgCtx();
    const { rows } = await tx.execute(sql`
      insert into emergency_events (org_id, started_by) values (${orgId}, ${userId})
      on conflict (org_id) where ended_at is null do nothing
      returning id`);
    if (rows[0]) {
      const id = String(rows[0].id);
      const name = await this.visits.userName(tx, userId);
      await this.alerts.raise(tx, orgId, { type: 'emergency', target: { type: 'emergency', id }, title: 'Emergency mode started', body: `Started by ${name}. Account for everyone on site.` });
      await writeAudit(tx, { orgId, actorId: userId, action: 'emergency.start', type: 'admin', targetType: 'emergency', targetId: id, summary: `${firstName(name)} started emergency roll call` });
    }
    const ev = await this.active(tx, orgId);
    if (!ev) throw noEmergency();
    return this.rollCall(tx, orgId, ev);
  }

  async current(): Promise<RollCall> {
    const { orgId, tx } = this.db.orgCtx();
    const ev = await this.active(tx, orgId);
    if (!ev) throw noEmergency();
    return this.rollCall(tx, orgId, ev);
  }

  async markSafe(body: unknown): Promise<RollCall> {
    const { orgId, tx, userId } = this.db.orgCtx();
    const b = parse(markInput, body);
    if (b.eventId && !isUuid(b.eventId)) throw noEmergency();
    const ev = b.eventId ? await this.byId(tx, orgId, b.eventId, true) : await this.active(tx, orgId, true);
    if (!ev) throw noEmergency();
    // A mark queued offline that arrives after the end is not applied: the summary is final.
    if (ev.endedAt) throw new AppError(409, 'emergency_ended', 'This emergency has ended');
    const visitId = b.visitId ?? '';
    const onSite = isUuid(visitId) ? await findVisits(tx, orgId, sql`${filterWhere('on_site')} and x.id = ${visitId}`) : [];
    if (!onSite.length) throw err.notFound('This person is not on the roll call');
    const localAt = localTime(b.at);
    await tx.execute(sql`
      insert into roll_call_marks (org_id, event_id, visit_id, safe, marked_by, marked_at, synced_at)
      values (${orgId}, ${ev.id}, ${visitId}, ${b.safe !== false}, ${userId}, ${localAt ?? new Date()}, ${localAt ? new Date() : null})`);
    return this.rollCall(tx, orgId, ev);
  }

  async alertSecurity(): Promise<{ unread: number }> {
    const { orgId, tx, userId } = this.db.orgCtx();
    const ev = await this.active(tx, orgId);
    if (!ev) throw noEmergency();
    const rc = await this.rollCall(tx, orgId, ev);
    const missing = rc.entries.filter((e) => !e.safe).length;
    const name = await this.visits.userName(tx, userId);
    await this.alerts.raise(tx, orgId, {
      type: 'emergency', target: { type: 'emergency', id: ev.id }, audience: 'emergency.start',
      title: 'Security alerted', body: `${name} asked security for help. ${missing} not yet accounted for.`,
    });
    await writeAudit(tx, { orgId, actorId: userId, action: 'emergency.alert_security', type: 'admin', targetType: 'emergency', targetId: ev.id, summary: `${firstName(name)} alerted security during the roll call` });
    return { unread: missing };
  }

  async end() {
    const { orgId, tx, userId } = this.db.orgCtx();
    const ev = await this.active(tx, orgId, true);
    if (!ev) throw noEmergency();
    const rc = await this.rollCall(tx, orgId, ev);
    const { rows } = await tx.execute(sql`update emergency_events set ended_at = now(), ended_by = ${userId} where org_id = ${orgId} and id = ${ev.id} returning ended_at`);
    const endedAt = new Date(String(rows[0]!.ended_at));
    const name = await this.visits.userName(tx, userId);
    const notAccounted = rc.entries.filter((e) => !e.safe);
    const accounted = rc.entries.length - notAccounted.length;
    const summary = {
      ...rc,
      endedAt: endedAt.toISOString(),
      endedByName: name,
      durationMinutes: Math.max(0, Math.round((endedAt.getTime() - ev.startedAt.getTime()) / 60_000)),
      accounted,
      total: rc.entries.length,
      notAccounted,
    };
    await this.push.toMembers(tx, orgId, null, 'Emergency ended', `${accounted} of ${rc.entries.length} accounted for`, { url: '/home', orgId, type: 'emergency_ended' });
    await writeAudit(tx, {
      orgId, actorId: userId, action: 'emergency.end', type: 'admin', targetType: 'emergency', targetId: ev.id,
      summary: `${firstName(name)} ended emergency roll call: ${accounted} of ${rc.entries.length} accounted for`,
    });
    return summary;
  }

  // ----- helpers -----

  private async active(tx: Tx, orgId: string, lock = false): Promise<Event | null> {
    return this.event(tx, orgId, sql`e.ended_at is null`, lock);
  }

  private async byId(tx: Tx, orgId: string, id: string, lock = false): Promise<Event | null> {
    return this.event(tx, orgId, sql`e.id = ${id}`, lock);
  }

  /** Marking and ending lock the event, so a mark cannot land after the end's summary was taken. */
  private async event(tx: Tx, orgId: string, where: ReturnType<typeof sql>, lock: boolean): Promise<Event | null> {
    if (lock) await tx.execute(sql`select 1 from emergency_events e where e.org_id = ${orgId} and ${where} for update`);
    const { rows } = await tx.execute(sql`
      select e.id, e.started_at, e.ended_at, u.name as started_by_name
      from emergency_events e left join users u on u.id = e.started_by
      where e.org_id = ${orgId} and ${where}
      order by e.started_at desc limit 1`);
    const r = rows[0];
    if (!r) return null;
    return { id: String(r.id), startedAt: new Date(String(r.started_at)), startedByName: String(r.started_by_name ?? ''), endedAt: r.ended_at ? new Date(String(r.ended_at)) : null };
  }

  /** Everyone on site now, with their latest mark in this emergency (latest by the phone's time). */
  private async rollCall(tx: Tx, orgId: string, ev: Event): Promise<RollCall> {
    const onSite = await findVisits(tx, orgId, filterWhere('on_site'), newestFirst);
    const { rows } = await tx.execute(sql`
      select distinct on (m.visit_id) m.visit_id, m.safe, m.marked_at, u.name as marked_by_name
      from roll_call_marks m left join users u on u.id = m.marked_by
      where m.org_id = ${orgId} and m.event_id = ${ev.id}
      order by m.visit_id, m.marked_at desc, coalesce(m.synced_at, m.marked_at) desc`);
    const marks = new Map(rows.map((r) => [String(r.visit_id), r]));
    return {
      eventId: ev.id,
      startedAt: ev.startedAt.toISOString(),
      startedByName: ev.startedByName,
      endedAt: iso(ev.endedAt),
      entries: onSite.map((v) => {
        const m = marks.get(v.id);
        return {
          visitId: v.id,
          name: v.visitor.name,
          company: v.visitor.company,
          hostName: v.hostName,
          safe: m ? Boolean(m.safe) : false,
          markedByName: m ? String(m.marked_by_name ?? '') || null : null,
          markedAt: m ? iso(new Date(String(m.marked_at))) : null,
        };
      }),
      syncedAt: new Date().toISOString(),
    };
  }
}

@Controller('emergency')
export class EmergencyController {
  constructor(@Inject(EmergencyService) private readonly emergency: EmergencyService) {}

  @OrgScoped()
  @Get()
  status() {
    return this.emergency.status();
  }

  @Requires('emergency.start')
  @Post('start')
  @HttpCode(200)
  start() {
    return this.emergency.start();
  }

  @OrgScoped()
  @Get('roll-call')
  rollCall() {
    return this.emergency.current();
  }

  @Requires('emergency.mark')
  @Post('mark-safe')
  @HttpCode(200)
  markSafe(@Body() body: unknown) {
    return this.emergency.markSafe(body);
  }

  @Requires('emergency.mark')
  @Post('alert-security')
  @HttpCode(200)
  alertSecurity() {
    return this.emergency.alertSecurity();
  }

  @Requires('emergency.end')
  @Post('end')
  @HttpCode(200)
  end() {
    return this.emergency.end();
  }
}
