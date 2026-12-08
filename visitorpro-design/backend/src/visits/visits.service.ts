/**
 * Visitors and visits (B2): list, counts, home summary, registration pre-check, walk-in registration
 * with its gate pass, detail with timeline, audited ID reveal, check-in and check-out.
 *
 * Behaviour follows the mock server (mobile src/mocks/handlers.ts), which the app was built against:
 * same checks in the same order, same error codes.
 */
import { randomUUID } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import { sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';

import { writeAudit } from '../common/audit';
import { csvRow } from '../common/csv';
import { AppError, err } from '../common/errors';
import { firstName, iso, pageWindow, parse, text, toPage, type Page } from '../common/http';
import { can, grantFor, roles } from '../common/permissions';
import { ENV, type Env } from '../config/env';
import { DbService, isUuid, type Tx } from '../db/db.service';
import { StorageService } from '../files/storage.service';
import { reasonText } from '../watchlist/watchlist.service';
import { AlertsService } from '../alerts/alerts.service';
import { KeysService } from '../keys/keys.service';
import { findPasses, issuePass, toPass, type Pass } from '../passes/passes.sql';
import {
  filterWhere,
  findVisits,
  isToday,
  newestFirst,
  normalizePhone,
  phoneSql,
  searchWhere,
  toVisit,
  visitFilters,
  type Visit,
  type VisitFilter,
  type VisitRow,
  visitQuery,
} from './visits.sql';

/** A local time from the phone counts if it is not more than a minute ahead of the server. */
const CLOCK_SKEW_MS = 60_000;

const CNIC = /^\d{5}-\d{7}-\d$/;
const idTypes = ['cnic', 'passport', 'licence'] as const;
const required = (max: number, label: string) => text(max).refine((s) => s.length > 0, `${label} is required`);
const uploadKey = z.string().max(120);

const createVisit = z.object({
  visitor: z.object({
    name: required(120, 'Name'),
    phone: required(40, 'Phone'),
    company: text(120).optional(),
    idType: z.enum(idTypes).optional(),
    idNumber: text(40).optional(),
  }),
  hostId: z.string().max(60).optional(),
  purpose: required(200, 'Purpose'),
  scenario: text(60).optional(),
  scenarioDetails: z.record(z.string(), z.unknown()).optional(),
  siteId: z.string().max(60).optional(),
  consent: z.boolean(),
  consentVersion: text(40).optional(),
  photoKey: uploadKey.optional(),
  idImageKey: uploadKey.optional(),
  watchlistOverrideNote: text(500).optional(),
  at: z.string().max(40).optional(),
});

const registrationCheck = z.object({
  name: text(120),
  phone: text(40),
  idType: z.enum(idTypes).optional(),
  idNumber: text(40).optional(),
});

const checkInOut = z.object({ at: z.string().max(40).optional(), gate: z.string().max(60).optional() });

const listQuery = z.object({
  status: z.enum(visitFilters, 'status must be all, on_site, expected, left or overstay').optional(),
  q: z.string().max(100).optional(),
  /** Times (ISO 8601): the visit's time (in, else expected, else registered) is from <= t < to. */
  from: z.string().max(40).optional(),
  to: z.string().max(40).optional(),
});

/** Most rows one visits export returns. */
export const VISITS_EXPORT_MAX = 50_000;

/** The from/to bounds of a list, counts or export query, as SQL on the visit's time. */
function rangeWhere(q: { from?: string; to?: string }): SQL {
  const bound = (v: string | undefined, name: string) => {
    if (!v) return null;
    const t = Date.parse(v);
    if (!Number.isFinite(t)) throw err.validation(`${name} must be a date and time (ISO 8601)`);
    return new Date(t);
  };
  const from = bound(q.from, 'from');
  const to = bound(q.to, 'to');
  if (from && to && from >= to) throw err.validation('from must be before to');
  const at = sql`coalesce(x.in_at, x.expected_at, x.created_at)`;
  return sql`${from ? sql`${at} >= ${from}` : sql`true`} and ${to ? sql`${at} < ${to}` : sql`true`}`;
}

/** Roles from the permission map, never by name: hosts decide their visitors' requests; on duty is everyone who does not run the organization. */
const roleList = (keep: (r: (typeof roles)[number]) => boolean) => sql`(${sql.join(roles.filter(keep).map((r) => sql`${r}`), sql`, `)})`;
const HOST_ROLES = roleList((r) => can(r, 'request.decide'));
const ON_DUTY_ROLES = roleList((r) => !can(r, 'org.manage'));

type VisitEvent = { type: string; at: string; byName: string | null; syncedAt: string | null; gateName?: string | null };

/** A local time sent by the phone: kept when it is a real time and not in the future (mock localTime). */
export function localTime(value: string | undefined): Date | null {
  const at = value ? Date.parse(value) : NaN;
  if (Number.isNaN(at) || at > Date.now() + CLOCK_SKEW_MS) return null;
  return new Date(at);
}

function scenarioDetailsOf(v: Record<string, unknown> | undefined): Record<string, string> | null {
  if (!v) return null;
  const out = Object.fromEntries(
    Object.entries(v)
      .filter(([k, x]) => typeof x === 'string' && x.trim() && k.length <= 60)
      .slice(0, 30)
      .map(([k, x]) => [k, (x as string).trim().slice(0, 500)]),
  );
  return Object.keys(out).length ? out : null;
}

@Injectable()
export class VisitsService {
  constructor(
    @Inject(DbService) private readonly db: DbService,
    @Inject(KeysService) private readonly keys: KeysService,
    @Inject(StorageService) private readonly storage: StorageService,
    @Inject(ENV) private readonly env: Env,
    @Inject(AlertsService) private readonly alerts: AlertsService,
  ) {}

  private today(column: ReturnType<typeof sql>) {
    return isToday(column, this.env.APP_TIMEZONE);
  }

  // ----- reads -----

  async list(query: Record<string, unknown>): Promise<Page<Visit>> {
    const { orgId, tx } = this.db.orgCtx();
    const q = parse(listQuery, query);
    const { offset, limit } = pageWindow(query);
    const where = sql`${filterWhere(q.status ?? 'all')} and ${searchWhere((q.q ?? '').trim())} and ${rangeWhere(q)}`;
    const rows = await findVisits(tx, orgId, where, sql`${newestFirst} limit ${limit + 1} offset ${offset}`);
    return toPage(rows.map(toVisit), offset, limit);
  }

  async counts(query: Record<string, unknown>): Promise<Record<VisitFilter, number>> {
    const { orgId, tx } = this.db.orgCtx();
    const q = parse(listQuery, query);
    const { rows } = await tx.execute(sql`
      select count(*)::int as all,
             count(*) filter (where x.status in ('on_site', 'overstay'))::int as on_site,
             count(*) filter (where x.status = 'expected')::int as expected,
             count(*) filter (where x.status = 'left')::int as left,
             count(*) filter (where x.status = 'overstay')::int as overstay
      from (${visitQuery(orgId, sql`${searchWhere((q.q ?? '').trim())} and ${rangeWhere(q)}`)}) x`);
    const r = rows[0] ?? {};
    return { all: Number(r.all ?? 0), on_site: Number(r.on_site ?? 0), expected: Number(r.expected ?? 0), left: Number(r.left ?? 0), overstay: Number(r.overstay ?? 0) };
  }

  /**
   * The visits table as CSV (W2, the web console's export), with the same filters as the list. Never
   * ID numbers. Written to the audit log after the read, with the count but not the search text.
   */
  async exportCsv(query: Record<string, unknown>): Promise<string> {
    const { orgId, tx, userId } = this.db.orgCtx();
    const q = parse(listQuery, query);
    const status = q.status ?? 'all';
    const search = (q.q ?? '').trim();
    const where = sql`${filterWhere(status)} and ${searchWhere(search)} and ${rangeWhere(q)}`;
    const rows = await findVisits(tx, orgId, where, sql`${newestFirst} limit ${VISITS_EXPORT_MAX}`);
    const sites = await tx.execute(sql`select id, name from sites where org_id = ${orgId}`);
    const siteName = new Map(sites.rows.map((r) => [String(r.id), String(r.name)]));
    const lines = rows.map((r) => {
      const v = toVisit(r);
      return csvRow([
        v.visitor.name, v.visitor.company, v.visitor.phone, v.hostName, v.purpose, v.status,
        v.expectedAt, v.inAt, v.outAt, v.passNumber, siteName.get(v.siteId) ?? '',
      ]);
    });
    const filters = [
      status === 'all' ? null : status,
      search ? 'with a search' : null,
      q.from ? `from ${q.from}` : null,
      q.to ? `to ${q.to}` : null,
    ].filter(Boolean);
    await writeAudit(tx, {
      orgId, actorId: userId, action: 'visits.export', type: 'admin', targetType: 'visits', targetId: status,
      summary: `${firstName(await this.userName(tx, userId))} exported ${rows.length} visits${filters.length ? ` (${filters.join(', ')})` : ''}`,
    });
    return ['visitor,company,phone,host,purpose,status,expected_at,in_at,out_at,pass_number,site', ...lines].join('\n');
  }

  async summary() {
    const { orgId, tx, role, userId } = this.db.orgCtx();
    const { rows } = await tx.execute(sql`
      select count(*) filter (where x.status in ('on_site', 'overstay'))::int as on_site,
             count(*) filter (where x.status = 'expected')::int as expected,
             count(*) filter (where x.status = 'left' and ${this.today(sql`x.out_at`)})::int as left_today,
             count(*) filter (where x.status = 'overstay')::int as overstay,
             round(avg(extract(epoch from (x.out_at - x.in_at)) / 60) filter (where x.status = 'left' and x.in_at is not null and ${this.today(sql`x.out_at`)}))::int as avg_minutes
      from (${visitQuery(orgId)}) x`);
    const counts = rows[0] ?? {};
    const extra = await tx.execute(sql`
      select (select capacity from organizations where id = ${orgId}) as capacity,
             (select count(*)::int from requests where org_id = ${orgId} and status = 'pending') as pending_requests,
             (select count(*)::int from memberships where org_id = ${orgId} and active and role in ${ON_DUTY_ROLES}) as staff_on_duty,
             (select count(*)::int from passes where org_id = ${orgId} and status = 'active' and valid_to >= now()) as active_passes`);
    const e = extra.rows[0] ?? {};
    // Unread alerts this role may see (audience is a permission action, or everyone).
    const alerts = await tx.execute(sql`
      select a.audience from alerts a
      where a.org_id = ${orgId}
        and not exists (select 1 from alert_reads r where r.org_id = a.org_id and r.alert_id = a.id and r.user_id = ${userId})`);
    const openAlerts = alerts.rows.filter((a) => !a.audience || can(role, a.audience as Parameters<typeof can>[1])).length;
    const recent = await findVisits(tx, orgId, this.today(sql`x.in_at`), sql`order by x.in_at desc, x.id limit 5`);
    return {
      onSite: Number(counts.on_site ?? 0),
      expected: Number(counts.expected ?? 0),
      leftToday: Number(counts.left_today ?? 0),
      overstay: Number(counts.overstay ?? 0),
      capacity: (e.capacity as number | null) ?? null,
      pendingRequests: Number(e.pending_requests ?? 0),
      staffOnDuty: Number(e.staff_on_duty ?? 0),
      activePasses: Number(e.active_passes ?? 0),
      openAlerts,
      avgVisitMinutes: counts.avg_minutes === null || counts.avg_minutes === undefined ? null : Number(counts.avg_minutes),
      recent: recent.map(toVisit),
    };
  }

  /** Before registering: the same person already inside or expected today, and a watchlist match. */
  async check(body: unknown) {
    const { orgId, tx } = this.db.orgCtx();
    const b = parse(registrationCheck, body);
    const phone = normalizePhone(b.phone);
    const idHash = b.idNumber ? this.keys.idHash(orgId, b.idNumber) : null;
    const current = sql`(x.status in ('on_site', 'overstay') or (x.in_at is not null and ${this.today(sql`x.in_at`)}) or (x.expected_at is not null and ${this.today(sql`x.expected_at`)}))`;
    const same = sql`((${phone} <> '' and ${phoneSql(sql`x.phone`)} = ${phone}) or (${idHash}::text is not null and x.id_number_hash = ${idHash}))`;
    const duplicates = await findVisits(tx, orgId, sql`${current} and ${same}`, newestFirst);
    const settings = await this.settings(tx, orgId);
    const hit = settings.watchlistScreening ? await this.watchlistHit(tx, orgId, b.name, b.idNumber ?? null) : null;
    return { duplicates: duplicates.map(toVisit), watchlist: hit ? { reason: hit.reason } : null };
  }

  async detail(visitId: string) {
    const { orgId, tx } = this.db.orgCtx();
    const v = await this.find(tx, orgId, visitId);
    const [passRow] = v.pass ? await findPasses(tx, orgId, sql`x.id = ${v.pass.id}`) : [];
    const names = await tx.execute(sql`
      select a.action, a.at, u.name from audit_log a join users u on u.id = a.actor_id
      where a.org_id = ${orgId} and a.target_type = 'visit' and a.target_id = ${v.id} and a.action in ('id.view', 'watchlist.override')`);
    const sites = await this.siteNames(tx, orgId);
    const registeredBy = v.registeredById ? await this.userName(tx, v.registeredById) : null;
    const events: VisitEvent[] = [];
    if (v.expectedAt && v.status === 'expected') events.push({ type: 'expected', at: v.expectedAt, byName: v.hostName, syncedAt: null });
    if (v.inAt) {
      events.push({ type: 'registered', at: v.inAt, byName: registeredBy, syncedAt: null });
      events.push({ type: 'checked_in', at: v.inAt, byName: null, syncedAt: iso(v.stored.inSyncedAt), gateName: v.stored.inGate ? (sites.get(v.stored.inGate) ?? null) : null });
    }
    for (const a of names.rows) {
      const type = a.action === 'id.view' ? 'id_viewed' : 'watchlist_override';
      events.push({ type, at: iso(new Date(String(a.at)))!, byName: String(a.name), syncedAt: null });
    }
    if (v.status === 'overstay' && v.pass) events.push({ type: 'overstay', at: v.pass.validTo.toISOString(), byName: null, syncedAt: null });
    if (v.outAt) events.push({ type: 'checked_out', at: v.outAt, byName: null, syncedAt: iso(v.stored.outSyncedAt), gateName: v.stored.outGate ? (sites.get(v.stored.outGate) ?? null) : null });
    events.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    const equipment = await tx.execute(
      sql`select id, number, status from equipment_passes where org_id = ${orgId} and visit_id = ${v.id} order by created_at desc`,
    );
    const items = equipment.rows.map((e) => ({ id: String(e.id), number: String(e.number), status: String(e.status) }));
    const open = items.find((e) => e.status === 'out_on_site');
    return {
      ...toVisit(v),
      timeline: events,
      pass: passRow ? toPass(passRow) : null,
      photoKey: v.photoKey,
      idImageKey: v.idImageKey,
      openEquipment: open ? { id: open.id, number: open.number } : null,
      equipment: items,
    };
  }

  async hosts(): Promise<{ id: string; name: string }[]> {
    const { orgId, tx } = this.db.orgCtx();
    const { rows } = await tx.execute(sql`
      select u.id, u.name from memberships m join users u on u.id = m.user_id
      where m.org_id = ${orgId} and m.active and m.role in ${HOST_ROLES} order by u.name, u.id`);
    return rows.map((r) => ({ id: String(r.id), name: String(r.name) }));
  }

  // ----- writes -----

  async create(body: unknown): Promise<{ visit: Visit; pass: Pass }> {
    const { orgId, tx, userId, role, siteId: memberSite } = this.db.orgCtx();
    const b = parse(createVisit, body);
    const name = b.visitor.name;
    const idNumber = b.visitor.idNumber || null;
    const settings = await this.settings(tx, orgId);

    if (b.visitor.idType === 'cnic' && idNumber && !CNIC.test(idNumber)) throw err.validation('CNIC must look like 12345-1234567-1');
    if (settings.requireIdScan && (!idNumber || !b.idImageKey)) {
      throw new AppError(400, 'id_required', 'This organization requires an ID number and ID photo for every visitor');
    }
    if (settings.photoPolicy === 'required' && !b.photoKey) throw new AppError(400, 'photo_required', 'This organization requires a visitor photo');
    if (settings.consent && b.consent !== true) throw new AppError(400, 'consent_required', 'The visitor must accept the privacy and NDA screen');

    let override: { watchId: string; note: string } | null = null;
    if (settings.watchlistScreening) {
      const hit = await this.watchlistHit(tx, orgId, name, idNumber);
      const note = b.watchlistOverrideNote ?? '';
      if (hit && !note) {
        // The alert must outlive this request, which fails: it is written in its own transaction.
        await this.db.withScope({ userId, orgId }, (alertTx) =>
          this.alerts.raise(alertTx, orgId, { type: 'watchlist', target: { type: 'watchlist', id: hit.id }, title: `Watchlist match: ${name}`, body: hit.reason, audience: 'watchlist.override' }),
        );
        throw new AppError(409, 'watchlist_match', `${name} matches the watchlist: ${hit.reason}`);
      }
      if (hit && !can(role, 'watchlist.override')) throw err.forbidden('Only security can let a watchlist match in');
      if (hit) override = { watchId: hit.id, note };
    }

    const host = b.hostId ? await this.host(tx, orgId, b.hostId) : null;
    const siteId = await this.siteFor(tx, orgId, b.siteId, memberSite);
    await this.claimUpload(tx, orgId, b.idImageKey, 'id_image');
    await this.claimUpload(tx, orgId, b.photoKey, 'visitor_photo');

    const localAt = localTime(b.at);
    const at = localAt ?? new Date();
    const id = idNumber ? await this.keys.protectId(tx, orgId, idNumber) : null;
    const visitor = await tx.execute(sql`
      insert into visitors (org_id, name, phone, company, id_type, id_number_cipher, id_number_hash, id_number_masked, id_image_key, photo_key)
      values (${orgId}, ${name}, ${b.visitor.phone}, ${b.visitor.company ?? ''}, ${idNumber ? (b.visitor.idType ?? null) : null},
              ${id?.cipher ?? null}, ${id?.hash ?? null}, ${id?.masked ?? null}, ${b.idImageKey ?? null}, ${b.photoKey ?? null})
      returning id`);
    const visitorId = String(visitor.rows[0]!.id);
    const visitId = randomUUID();
    await tx.execute(sql`
      insert into visits (id, org_id, visitor_id, host_id, registered_by, site_id, purpose, scenario, scenario_details, status,
                          in_at, in_synced_at, consent_at, consent_version)
      values (${visitId}, ${orgId}, ${visitorId}, ${host?.id ?? null}, ${userId}, ${siteId}, ${b.purpose}, ${b.scenario || null},
              ${JSON.stringify(scenarioDetailsOf(b.scenarioDetails))}::jsonb, 'on_site',
              ${at}, ${localAt ? new Date() : null}, ${b.consent ? at : null}, ${b.consent ? b.consentVersion || null : null})`);
    const pass = await issuePass(tx, this.keys, { orgId, visitId, siteId, validFrom: at, userId });

    const actor = firstName(await this.userName(tx, userId));
    if (override) {
      // The override and its note are logged (PRD section 9).
      await writeAudit(tx, {
        orgId, actorId: userId, action: 'watchlist.override', type: 'admin', targetType: 'visit', targetId: visitId,
        summary: `${actor} let ${name} in despite a watchlist match: ${override.note}`,
      });
    }
    await writeAudit(tx, { orgId, actorId: userId, action: 'visit.checkin', type: 'passes', targetType: 'visit', targetId: visitId, summary: `${actor} registered ${name}` });
    const v = await this.find(tx, orgId, visitId);
    return { visit: toVisit(v), pass };
  }

  /** The full ID number: audited every time; staff only for visitors they host or registered. */
  async revealId(visitId: string): Promise<{ idNumber: string }> {
    const { orgId, tx, userId, role } = this.db.orgCtx();
    const v = await this.find(tx, orgId, visitId);
    if (!v.idNumberCipher) throw err.notFound('No ID was recorded for this visit');
    if (grantFor(role, 'id.view') === 'own' && v.hostId !== userId && v.registeredById !== userId) {
      throw err.forbidden('You can only see IDs of your own visitors');
    }
    const idNumber = await this.keys.revealId(tx, orgId, v.idNumberCipher);
    await writeAudit(tx, {
      orgId, actorId: userId, action: 'id.view', type: 'id_access', targetType: 'visit', targetId: v.id,
      summary: `${firstName(await this.userName(tx, userId))} viewed the ID of ${v.visitor.name}`,
    });
    return { idNumber };
  }

  async checkIn(visitId: string, body: unknown): Promise<Visit> {
    const { orgId, tx, userId } = this.db.orgCtx();
    const b = parse(checkInOut, body);
    const v = await this.find(tx, orgId, visitId, true);
    // A pass revoked while the phone was offline: the queued check-in is rejected (PRD section 11).
    if (v.pass?.status === 'revoked') throw new AppError(409, 'pass_revoked', `The gate pass of ${v.visitor.name} was revoked`);
    // Another phone got there first (a queued check-in synced late): a distinct code, so the app treats it as done.
    if (v.status === 'on_site' || v.status === 'overstay' || v.status === 'left') {
      throw new AppError(409, 'already_checked_in', `${v.visitor.name} was already checked in`);
    }
    if (v.status !== 'expected') throw err.conflict('This visitor is not expected');
    const localAt = localTime(b.at);
    const gate = await this.gate(tx, orgId, b.gate);
    await tx.execute(sql`
      update visits set status = 'on_site', in_at = ${localAt ?? new Date()}, in_synced_at = ${localAt ? new Date() : null}, in_gate = ${gate}
      where org_id = ${orgId} and id = ${v.id}`);
    if (v.pass) await tx.execute(sql`update passes set status = 'used' where org_id = ${orgId} and id = ${v.pass.id} and status = 'active'`);
    await writeAudit(tx, {
      orgId, actorId: userId, action: 'visit.checkin', type: 'passes', targetType: 'visit', targetId: v.id,
      summary: `${firstName(await this.userName(tx, userId))} checked in ${v.visitor.name}`,
    });
    return toVisit(await this.find(tx, orgId, v.id));
  }

  async checkOut(visitId: string, body: unknown): Promise<Visit> {
    const { orgId, tx, userId } = this.db.orgCtx();
    const b = parse(checkInOut, body);
    const v = await this.find(tx, orgId, visitId, true);
    if (v.status === 'left') throw new AppError(409, 'already_checked_out', `${v.visitor.name} was already checked out`);
    if (v.status !== 'on_site' && v.status !== 'overstay') throw err.conflict('This visitor is not on site');
    // UC-09: an equipment pass still out on site blocks check-out until it is resolved.
    const open = await tx.execute(
      sql`select number from equipment_passes where org_id = ${orgId} and visit_id = ${v.id} and status = 'out_on_site' limit 1`,
    );
    if (open.rows[0]) throw new AppError(409, 'equipment_open', `Equipment pass ${String(open.rows[0].number)} is still open`);
    const localAt = localTime(b.at);
    const gate = await this.gate(tx, orgId, b.gate);
    await tx.execute(sql`
      update visits set status = 'left', out_at = ${localAt ?? new Date()}, out_synced_at = ${localAt ? new Date() : null}, out_gate = ${gate}
      where org_id = ${orgId} and id = ${v.id}`);
    await tx.execute(sql`update passes set status = 'used' where org_id = ${orgId} and visit_id = ${v.id} and status = 'active'`);
    await writeAudit(tx, {
      orgId, actorId: userId, action: 'visit.checkout', type: 'passes', targetType: 'visit', targetId: v.id,
      summary: `${firstName(await this.userName(tx, userId))} checked out ${v.visitor.name}`,
    });
    return toVisit(await this.find(tx, orgId, v.id));
  }

  // ----- helpers -----

  private async find(tx: Tx, orgId: string, visitId: string, lock = false): Promise<VisitRow> {
    if (!isUuid(visitId)) throw err.notFound('Visit not found');
    // Check-in and check-out lock the visit first, so two phones syncing at once see each other's write.
    if (lock) await tx.execute(sql`select 1 from visits where org_id = ${orgId} and id = ${visitId} for update`);
    const [v] = await findVisits(tx, orgId, sql`x.id = ${visitId}`);
    if (!v) throw err.notFound('Visit not found');
    return v;
  }

  private async settings(tx: Tx, orgId: string) {
    const { rows } = await tx.execute(sql`
      select s.require_id_scan, s.consent, s.watchlist_screening, o.photo_policy
      from org_settings s join organizations o on o.id = s.org_id where s.org_id = ${orgId}`);
    const r = rows[0];
    if (!r) throw err.notFound('Settings not found');
    return {
      requireIdScan: Boolean(r.require_id_scan),
      consent: Boolean(r.consent),
      watchlistScreening: Boolean(r.watchlist_screening),
      photoPolicy: String(r.photo_policy),
    };
  }

  /** A watchlist entry with the same ID number (by keyed hash) or the same name. */
  private async watchlistHit(tx: Tx, orgId: string, name: string, idNumber: string | null): Promise<{ id: string; reason: string } | null> {
    const hash = idNumber ? this.keys.idHash(orgId, idNumber) : null;
    const { rows } = await tx.execute(sql`
      select id, reason_code, note from watchlist
      where org_id = ${orgId} and ((${hash}::text is not null and id_hash = ${hash}) or (name is not null and lower(name) = lower(${name})))
      order by created_at limit 1`);
    const r = rows[0];
    if (!r) return null;
    return { id: String(r.id), reason: reasonText(String(r.reason_code), (r.note as string | null) ?? null) };
  }

  /** Hosts are active admins and staff of the organization. */
  private async host(tx: Tx, orgId: string, hostId: string): Promise<{ id: string }> {
    if (!isUuid(hostId)) throw err.validation('hostId is not a host in this organization');
    const { rows } = await tx.execute(
      sql`select user_id from memberships where org_id = ${orgId} and user_id = ${hostId} and active and role in ${HOST_ROLES}`,
    );
    if (!rows[0]) throw err.validation('hostId is not a host in this organization');
    return { id: hostId };
  }

  /** The site asked for (must be this organization's), else the member's site, else the first site. */
  async siteFor(tx: Tx, orgId: string, requested: string | undefined, memberSite: string | null): Promise<string> {
    if (requested) {
      if (!isUuid(requested)) throw err.validation('siteId is not a site of this organization');
      const { rows } = await tx.execute(sql`select id from sites where org_id = ${orgId} and id = ${requested}`);
      if (!rows[0]) throw err.validation('siteId is not a site of this organization');
      return requested;
    }
    if (memberSite) return memberSite;
    const { rows } = await tx.execute(sql`select id from sites where org_id = ${orgId} order by created_at, id limit 1`);
    if (!rows[0]) throw err.conflict('This organization has no site');
    return String(rows[0].id);
  }

  /** The gate of a check-in or check-out: a site of this organization, or not recorded (mock gateOf). */
  private async gate(tx: Tx, orgId: string, gate: string | undefined): Promise<string | null> {
    if (!gate || !isUuid(gate)) return null;
    const { rows } = await tx.execute(sql`select id from sites where org_id = ${orgId} and id = ${gate}`);
    return rows[0] ? gate : null;
  }

  /**
   * A photo key on a visit must be an upload this API signed, for this organization and purpose, not
   * used before, and actually uploaded.
   */
  async claimUpload(tx: Tx, orgId: string, key: string | undefined, purpose: 'id_image' | 'visitor_photo' | 'equipment_entry' | 'equipment_return', field = purpose === 'id_image' ? 'idImageKey' : 'photoKey') {
    if (!key) return;
    const { rows } = await tx.execute(sql`
      update uploads set used_at = now()
      where org_id = ${orgId} and key = ${key} and purpose = ${purpose} and used_at is null
      returning key`);
    if (!rows[0]) throw err.validation(`${field} is not an unused upload of this organization`);
    if (!(await this.storage.exists(orgId, key))) throw err.validation(`${field} was not uploaded`);
  }

  private async siteNames(tx: Tx, orgId: string): Promise<Map<string, string>> {
    const { rows } = await tx.execute(sql`select id, name from sites where org_id = ${orgId}`);
    return new Map(rows.map((r) => [String(r.id), String(r.name)]));
  }

  async userName(tx: Tx, userId: string): Promise<string> {
    const { rows } = await tx.execute(sql`select name from users where id = ${userId}`);
    return String(rows[0]?.name ?? '');
  }
}
