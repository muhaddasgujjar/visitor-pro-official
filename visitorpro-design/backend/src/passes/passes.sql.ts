/**
 * The pass row as the API returns it, read with one query shape everywhere (list, counts, detail,
 * gate list, scan), so the derived statuses mean the same in each:
 * - a pass still active after its window reads as expired;
 * - its visitor on site after the window reads as overstay (as in visits.sql.ts).
 */
import { randomUUID } from 'node:crypto';

import { sql, type SQL } from 'drizzle-orm';

import { sha256Hex } from '../common/crypto';
import { iso } from '../common/http';
import type { Executor, OrgKeys } from '../keys/org-keys';
import type { VisitStatus } from '../visits/visits.sql';

/** Pass validity: from check-in (walk-in) or the expected time (invite), ten hours (mock newPass). */
export const PASS_HOURS = 10;

export const passFilters = ['all', 'active', 'used', 'expired', 'revoked'] as const;
export type PassFilter = (typeof passFilters)[number];
export type PassStatus = Exclude<PassFilter, 'all'>;

export const channels = ['whatsapp', 'sms', 'email'] as const;
export type Channel = (typeof channels)[number];

export type Pass = {
  id: string;
  orgId: string;
  visitId: string;
  number: string;
  qrToken: string;
  siteId: string;
  validFrom: string;
  validTo: string;
  status: PassStatus;
};

export type PassListItem = Pass & { visitorName: string; company: string | null; hostName: string | null; visitStatus: VisitStatus };

export type PassDetail = PassListItem & {
  siteName: string;
  purpose: string;
  deliveredVia: Channel | null;
  issuedById: string | null;
  resendChannels: Channel[];
  revokedReason: string | null;
  revokedByName: string | null;
};

/** Internal fields some routes need and the API never returns. */
export type PassRow = PassDetail & {
  storedStatus: string;
  visitStoredStatus: string;
  tokenHash: string;
  visitorPhone: string;
  email: string | null;
  /** The visitor matches the watchlist (by keyed ID hash or name). */
  blocked: boolean;
};

const base = sql`
  select p.id, p.org_id, p.visit_id, p.number, p.qr_token, p.token_hash, p.site_id, p.valid_from, p.valid_to,
         p.status as stored_status,
         case when p.status = 'active' and p.valid_to < now() then 'expired' else p.status end as status,
         p.delivered_via, p.revoked_reason, ru.name as revoked_by_name, p.created_at,
         v.status as visit_stored_status,
         case when v.status = 'on_site' and p.valid_to < now() then 'overstay' else v.status end as visit_status,
         v.purpose, v.registered_by, v.email,
         vr.name as visitor_name, vr.phone as visitor_phone, vr.company,
         h.name as host_name, s.name as site_name,
         exists (
           select 1 from watchlist w
           where w.org_id = p.org_id
             and ((vr.id_number_hash is not null and w.id_hash = vr.id_number_hash) or (w.name is not null and lower(w.name) = lower(vr.name)))
         ) as blocked
  from passes p
  join visits v on v.org_id = p.org_id and v.id = p.visit_id
  join visitors vr on vr.org_id = v.org_id and vr.id = v.visitor_id
  left join users h on h.id = v.host_id
  left join users ru on ru.id = p.revoked_by
  left join sites s on s.org_id = p.org_id and s.id = p.site_id`;

/** Wraps the base query so filters can use the derived statuses: select … from (base) x where …. */
export function passQuery(orgId: string, where: SQL = sql`true`, tail: SQL = sql``): SQL {
  return sql`select * from (${base} where p.org_id = ${orgId}) x where ${where} ${tail}`;
}

/** Newest window first (mock: sorted by validFrom, descending). */
export const newestFirst = sql`order by x.valid_from desc, x.id`;

export function filterWhere(filter: PassFilter): SQL {
  return filter === 'all' ? sql`true` : sql`x.status = ${filter}`;
}

/** Pass number, visitor name or company contains q (case-insensitive, LIKE wildcards escaped). */
export function searchWhere(q: string): SQL {
  if (!q) return sql`true`;
  const like = `%${q.toLowerCase().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  return sql`(lower(x.number) like ${like} or lower(x.visitor_name) like ${like} or lower(x.company) like ${like})`;
}

const date = (v: unknown) => (v instanceof Date ? v : new Date(String(v)));

/** Visits whose pass can still be sent to the visitor: expected (invites) and on site (walk-ins, who keep it to leave). */
export const SENDABLE_VISITS: readonly string[] = ['expected', 'on_site'];

/** Channels a pass can be sent by: the phone always, email when the visitor gave an address; only while the visit is open. */
export function resendChannelsOf(visitStoredStatus: string, email: string | null): Channel[] {
  if (!SENDABLE_VISITS.includes(visitStoredStatus)) return [];
  return email ? ['whatsapp', 'sms', 'email'] : ['whatsapp', 'sms'];
}

export function toPassRow(r: Record<string, unknown>): PassRow {
  const status = r.status as PassStatus;
  const storedStatus = String(r.stored_status);
  const email = (r.email as string | null) ?? null;
  return {
    id: String(r.id),
    orgId: String(r.org_id),
    visitId: String(r.visit_id),
    number: String(r.number),
    qrToken: String(r.qr_token),
    siteId: String(r.site_id),
    validFrom: iso(date(r.valid_from))!,
    validTo: iso(date(r.valid_to))!,
    status,
    visitorName: String(r.visitor_name),
    company: (r.company as string | null) || null,
    hostName: (r.host_name as string | null) ?? null,
    visitStatus: r.visit_status as VisitStatus,
    siteName: String(r.site_name ?? ''),
    purpose: String(r.purpose ?? ''),
    deliveredVia: (r.delivered_via as Channel | null) ?? null,
    issuedById: (r.registered_by as string | null) ?? null,
    resendChannels: status === 'active' ? resendChannelsOf(String(r.visit_stored_status), email) : [],
    revokedReason: storedStatus === 'revoked' ? ((r.revoked_reason as string | null) ?? null) : null,
    revokedByName: storedStatus === 'revoked' ? ((r.revoked_by_name as string | null) ?? null) : null,
    storedStatus,
    visitStoredStatus: String(r.visit_stored_status),
    tokenHash: String(r.token_hash),
    visitorPhone: String(r.visitor_phone ?? ''),
    email,
    blocked: Boolean(r.blocked),
  };
}

export const toPass = (p: PassRow): Pass => ({
  id: p.id, orgId: p.orgId, visitId: p.visitId, number: p.number, qrToken: p.qrToken, siteId: p.siteId, validFrom: p.validFrom, validTo: p.validTo, status: p.status,
});

export const toListItem = (p: PassRow): PassListItem => ({ ...toPass(p), visitorName: p.visitorName, company: p.company, hostName: p.hostName, visitStatus: p.visitStatus });

export const toDetail = (p: PassRow): PassDetail => ({
  ...toListItem(p),
  siteName: p.siteName,
  purpose: p.purpose,
  deliveredVia: p.deliveredVia,
  issuedById: p.issuedById,
  resendChannels: p.resendChannels,
  revokedReason: p.revokedReason,
  revokedByName: p.revokedByName,
});

export async function findPasses(db: Executor, orgId: string, where?: SQL, tail?: SQL): Promise<PassRow[]> {
  const { rows } = await db.execute(passQuery(orgId, where, tail));
  return rows.map(toPassRow);
}

export type IssuePassInput = {
  orgId: string;
  visitId: string;
  siteId: string;
  validFrom: Date;
  userId: string;
  /** Keyed hash of the invite's one-time code; walk-ins have none. */
  oneTimeCodeHash?: string | null;
};

/** Numbers the pass (VP-0001, … per organization), signs its QR token and stores it as active. */
export async function issuePass(tx: Executor, keys: OrgKeys, input: IssuePassInput): Promise<Pass> {
  const { orgId, visitId, siteId, validFrom, userId } = input;
  const counter = await tx.execute(sql`
    insert into org_counters (org_id, name, value) values (${orgId}, 'pass', 1)
    on conflict (org_id, name) do update set value = org_counters.value + 1
    returning value`);
  const number = `VP-${String(counter.rows[0]!.value).padStart(4, '0')}`;
  const id = randomUUID();
  const validTo = new Date(validFrom.getTime() + PASS_HOURS * 3_600_000);
  const { token, kid } = await keys.signQr(tx, orgId, {
    org: orgId, pass: id, site: siteId, nbf: Math.floor(validFrom.getTime() / 1000), exp: Math.floor(validTo.getTime() / 1000),
  });
  await tx.execute(sql`
    insert into passes (id, org_id, visit_id, number, qr_token, token_hash, kid, one_time_code_hash, site_id, valid_from, valid_to, status, issued_by)
    values (${id}, ${orgId}, ${visitId}, ${number}, ${token}, ${sha256Hex(token)}, ${kid}, ${input.oneTimeCodeHash ?? null}, ${siteId},
            ${validFrom}, ${validTo}, 'active', ${userId})`);
  return { id, orgId, visitId, number, qrToken: token, siteId, validFrom: validFrom.toISOString(), validTo: validTo.toISOString(), status: 'active' };
}
