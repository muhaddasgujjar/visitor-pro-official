/**
 * The visit row as the API returns it, read with one query shape everywhere (list, detail, summary,
 * duplicates), so the derived status means the same in each.
 *
 * Overstay is derived, not stored: a visitor on site whose pass window has ended is "overstay". B7's
 * sweep raises the alert; reads never wait for it.
 */
import { sql, type SQL } from 'drizzle-orm';

import { iso } from '../common/http';
import type { Executor } from '../keys/org-keys';

export type VisitStatus = 'expected' | 'on_site' | 'left' | 'overstay' | 'declined';
export const visitFilters = ['all', 'on_site', 'expected', 'left', 'overstay'] as const;
export type VisitFilter = (typeof visitFilters)[number];

export type Visit = {
  id: string;
  orgId: string;
  visitor: { id: string; name: string; phone: string; company: string; idType: 'cnic' | 'passport' | 'licence' | null; idNumberMasked: string | null };
  hostId: string | null;
  hostName: string | null;
  siteId: string;
  purpose: string;
  scenario: string | null;
  scenarioDetails: Record<string, string> | null;
  status: VisitStatus;
  expectedAt: string | null;
  inAt: string | null;
  outAt: string | null;
  consentAt: string | null;
  passNumber: string | null;
  registeredById: string | null;
};

/** Internal fields some routes need and the API never returns. */
export type VisitRow = Visit & {
  stored: { status: string; inSyncedAt: Date | null; outSyncedAt: Date | null; inGate: string | null; outGate: string | null };
  idNumberCipher: Buffer | null;
  idImageKey: string | null;
  photoKey: string | null;
  pass: { id: string; status: string; validTo: Date } | null;
};

/** Effective status: on site past the pass window reads as overstay. */
export const effectiveStatus = sql`case when v.status = 'on_site' and p.valid_to < now() then 'overstay' else v.status end`;

const base = sql`
  select v.id, v.org_id, v.visitor_id, vr.name as visitor_name, vr.phone, vr.company, vr.id_type, vr.id_number_masked,
         vr.id_number_cipher, vr.id_number_hash, vr.id_image_key, vr.photo_key,
         v.host_id, h.name as host_name, v.site_id, v.purpose, v.scenario, v.scenario_details,
         v.status as stored_status, ${effectiveStatus} as status,
         v.expected_at, v.in_at, v.in_synced_at, v.in_gate, v.out_at, v.out_synced_at, v.out_gate, v.consent_at,
         v.registered_by, v.created_at,
         p.id as pass_id, p.number as pass_number, p.status as pass_status, p.valid_to as pass_valid_to
  from visits v
  join visitors vr on vr.org_id = v.org_id and vr.id = v.visitor_id
  left join users h on h.id = v.host_id
  left join lateral (
    select id, number, status, valid_to from passes
    where passes.org_id = v.org_id and passes.visit_id = v.id
    order by created_at desc limit 1
  ) p on true`;

/** Wraps the base query so filters can use the derived status: select … from (base) x where …. */
export function visitQuery(orgId: string, where: SQL = sql`true`, tail: SQL = sql``): SQL {
  return sql`select * from (${base} where v.org_id = ${orgId}) x where ${where} ${tail}`;
}

export const newestFirst = sql`order by coalesce(x.in_at, x.expected_at, x.created_at) desc, x.id`;

export function filterWhere(filter: VisitFilter): SQL {
  if (filter === 'all') return sql`true`;
  if (filter === 'on_site') return sql`x.status in ('on_site', 'overstay')`;
  return sql`x.status = ${filter}`;
}

/** Visitor name, company or pass number contains q (case-insensitive, LIKE wildcards escaped). */
export function searchWhere(q: string): SQL {
  if (!q) return sql`true`;
  const like = `%${q.toLowerCase().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  return sql`(lower(x.visitor_name) like ${like} or lower(x.company) like ${like} or lower(coalesce(x.pass_number, '')) like ${like})`;
}

/** Phone numbers compare by digits, a leading 0 read as Pakistan's 92 (mock normalizePhone). */
export const normalizePhone = (p: string) => p.replace(/[^\d]/g, '').replace(/^0/, '92');
export const phoneSql = (column: SQL) => sql`regexp_replace(regexp_replace(${column}, '[^0-9]', '', 'g'), '^0', '92')`;

const date = (v: unknown) => (v instanceof Date ? v : v ? new Date(String(v)) : null);

export function toVisitRow(r: Record<string, unknown>): VisitRow {
  return {
    id: String(r.id),
    orgId: String(r.org_id),
    visitor: {
      id: String(r.visitor_id),
      name: String(r.visitor_name),
      phone: String(r.phone),
      company: String(r.company ?? ''),
      idType: (r.id_type as Visit['visitor']['idType']) ?? null,
      idNumberMasked: (r.id_number_masked as string | null) ?? null,
    },
    hostId: (r.host_id as string | null) ?? null,
    hostName: (r.host_name as string | null) ?? null,
    siteId: String(r.site_id),
    purpose: String(r.purpose),
    scenario: (r.scenario as string | null) ?? null,
    scenarioDetails: (r.scenario_details as Record<string, string> | null) ?? null,
    status: r.status as VisitStatus,
    expectedAt: iso(date(r.expected_at)),
    inAt: iso(date(r.in_at)),
    outAt: iso(date(r.out_at)),
    consentAt: iso(date(r.consent_at)),
    passNumber: (r.pass_number as string | null) ?? null,
    registeredById: (r.registered_by as string | null) ?? null,
    stored: {
      status: String(r.stored_status),
      inSyncedAt: date(r.in_synced_at),
      outSyncedAt: date(r.out_synced_at),
      inGate: (r.in_gate as string | null) ?? null,
      outGate: (r.out_gate as string | null) ?? null,
    },
    idNumberCipher: (r.id_number_cipher as Buffer | null) ?? null,
    idImageKey: (r.id_image_key as string | null) ?? null,
    photoKey: (r.photo_key as string | null) ?? null,
    pass: r.pass_id ? { id: String(r.pass_id), status: String(r.pass_status), validTo: date(r.pass_valid_to)! } : null,
  };
}

/** The public shape: no cipher, keys, gates or sync times. */
export function toVisit(v: VisitRow): Visit {
  const { stored: _s, idNumberCipher: _c, idImageKey: _i, photoKey: _p, pass: _pass, ...visit } = v;
  return visit;
}

export async function findVisits(db: Executor, orgId: string, where?: SQL, tail?: SQL): Promise<VisitRow[]> {
  const { rows } = await db.execute(visitQuery(orgId, where, tail));
  return rows.map(toVisitRow);
}

/** "Today" in the organization's time zone (APP_TIMEZONE), for a timestamptz expression. */
export const isToday = (column: SQL, tz: string) => sql`(${column} at time zone ${tz})::date = (now() at time zone ${tz})::date`;
