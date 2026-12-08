/**
 * Alerts (B4): the in-app list with read state per member, and raising an alert, which also pushes it
 * to the phones of the members it is for. An alert's audience is a permission action (only roles that
 * may do it see the alert) or null for everyone in the organization.
 */
import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { z } from 'zod';

import { err } from '../common/errors';
import { iso, pageWindow, parse, toPage, type Page } from '../common/http';
import { allowedActions, type Action, type Role } from '../common/permissions';
import { DbService, isUuid, type Tx } from '../db/db.service';
import { Push } from './push';

export type AlertType = 'overstay' | 'watchlist' | 'mismatch' | 'emergency' | 'request' | 'unreturned';
export type AlertTarget = { type: 'visit' | 'pass' | 'equipment' | 'emergency' | 'requests' | 'watchlist'; id: string | null };

export type Alert = {
  id: string;
  type: AlertType;
  targetId: string;
  target: AlertTarget;
  title: string;
  body: string;
  at: string;
  readAt: string | null;
};

export type RaiseInput = {
  type: AlertType;
  target: AlertTarget;
  title: string;
  body: string;
  audience?: Action | null;
  /** Raise at most one alert of this type for this target (a watchlist match at the gate, an overstay). */
  once?: boolean;
};

/** Where a notification opens in the app (mobile src/lib/alertLinks.ts). */
export function hrefForTarget(target: AlertTarget): string {
  switch (target.type) {
    case 'visit':
      return `/visit/${target.id}`;
    case 'pass':
      return `/pass/${target.id}`;
    case 'equipment':
      return `/equipment/${target.id}`;
    case 'emergency':
      return '/emergency';
    case 'requests':
      return '/requests';
    case 'watchlist':
      return '/watchlist';
  }
}

const listQuery = z.object({ unread: z.enum(['true', 'false'], 'unread must be true or false').optional() });

/** Alerts this role may see: no audience, or an action the role is allowed. */
const visibleTo = (role: Role) => sql`(a.audience is null or a.audience in (${sql.join(allowedActions(role).map((x) => sql`${x}`), sql`, `)}))`;

function toAlert(r: Record<string, unknown>): Alert {
  const targetId = (r.target_id as string | null) ?? null;
  return {
    id: String(r.id),
    type: r.type as AlertType,
    targetId: targetId ?? '',
    target: { type: r.target_type as AlertTarget['type'], id: targetId },
    title: String(r.title),
    body: String(r.body),
    at: iso(new Date(String(r.at)))!,
    readAt: r.read_at ? iso(new Date(String(r.read_at))) : null,
  };
}

@Injectable()
export class AlertsService {
  constructor(
    @Inject(DbService) private readonly db: DbService,
    @Inject(Push) private readonly push: Push,
  ) {}

  /** Stores an alert in the caller's transaction and pushes it to the members it is for. Returns its id, or null when `once` found one already. */
  async raise(tx: Tx, orgId: string, a: RaiseInput): Promise<string | null> {
    const audience = a.audience ?? null;
    const values = sql`${orgId}, ${a.type}, ${a.target.type}, ${a.target.id}, ${a.title}, ${a.body}, ${audience}`;
    const { rows } = a.once
      ? await tx.execute(sql`
          insert into alerts (org_id, type, target_type, target_id, title, body, audience)
          select ${values}
          where not exists (select 1 from alerts where org_id = ${orgId} and type = ${a.type} and target_type = ${a.target.type} and target_id = ${a.target.id})
          returning id`)
      : await tx.execute(sql`insert into alerts (org_id, type, target_type, target_id, title, body, audience) values (${values}) returning id`);
    const id = rows[0] ? String(rows[0].id) : null;
    if (id) await this.push.toMembers(tx, orgId, audience, a.title, a.body, { url: hrefForTarget(a.target), orgId, alertId: id, type: a.type });
    return id;
  }

  /** Newest first; `unread=true` leaves out what the caller has read. */
  async list(query: Record<string, unknown>): Promise<Page<Alert>> {
    const { orgId, tx, userId, role } = this.db.orgCtx();
    const q = parse(listQuery, query);
    const { offset, limit } = pageWindow(query);
    const { rows } = await tx.execute(sql`
      ${this.base(orgId, userId, role)} ${q.unread === 'true' ? sql`and r.read_at is null` : sql``}
      order by a.at desc, a.id limit ${limit + 1} offset ${offset}`);
    return toPage(rows.map(toAlert), offset, limit);
  }

  async count(): Promise<{ unread: number }> {
    const { orgId, tx, userId, role } = this.db.orgCtx();
    return { unread: await this.unread(tx, orgId, userId, role) };
  }

  async readAll(): Promise<{ unread: number }> {
    const { orgId, tx, userId, role } = this.db.orgCtx();
    await tx.execute(sql`
      insert into alert_reads (org_id, alert_id, user_id)
      select a.org_id, a.id, ${userId} from alerts a
      where a.org_id = ${orgId} and ${visibleTo(role)}
      on conflict (alert_id, user_id) do nothing`);
    return { unread: 0 };
  }

  async read(alertId: string): Promise<Alert> {
    const { orgId, tx, userId, role } = this.db.orgCtx();
    if (!isUuid(alertId)) throw err.notFound('Alert not found');
    const visible = await tx.execute(sql`select a.id from alerts a where a.org_id = ${orgId} and a.id = ${alertId} and ${visibleTo(role)}`);
    if (!visible.rows[0]) throw err.notFound('Alert not found');
    await tx.execute(sql`
      insert into alert_reads (org_id, alert_id, user_id) values (${orgId}, ${alertId}, ${userId})
      on conflict (alert_id, user_id) do nothing`);
    const { rows } = await tx.execute(sql`${this.base(orgId, userId, role)} and a.id = ${alertId}`);
    return toAlert(rows[0]!);
  }

  async unread(tx: Tx, orgId: string, userId: string, role: Role): Promise<number> {
    const { rows } = await tx.execute(sql`select count(*)::int as n from (${this.base(orgId, userId, role)} and r.read_at is null) x`);
    return Number(rows[0]?.n ?? 0);
  }

  private base(orgId: string, userId: string, role: Role) {
    return sql`
      select a.id, a.type, a.target_type, a.target_id, a.title, a.body, a.at, r.read_at
      from alerts a
      left join alert_reads r on r.org_id = a.org_id and r.alert_id = a.id and r.user_id = ${userId}
      where a.org_id = ${orgId} and ${visibleTo(role)}`;
  }
}
