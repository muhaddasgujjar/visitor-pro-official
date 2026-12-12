/**
 * Mock server for the /v1 API (PRD section 11), written as MSW request handlers.
 * The same handlers run in the app and in Jest, through createMockFetch (in-process, no network).
 *
 * Contract rules it enforces, so screens are built against real behaviour:
 * - bearer token on every route except sign-up, log-in and refresh;
 * - X-Org-Id checked against the caller's active memberships;
 * - role checks from the permission map (src/lib/permissions.ts);
 * - Idempotency-Key required on every write; a repeated key replays the first response;
 * - errors as {code, message}; cursor pagination on lists.
 */
// Narrow entry points: the 'msw' root also loads the WebSocket and SSE handlers, which touch
// BroadcastChannel and EventTarget at import time, which React Native (Hermes) may not provide.
import { http, HttpResponse } from 'msw/http';
import type { JsonBodyType } from 'msw';

import type * as S from '@/api/schema';
import { getPlaybook } from '@/features/playbooks';
import { can, grantFor, isRole, type Action, type Role } from '@/lib/permissions';
import { sha256Hex } from '@/lib/sha256';
import { isValidCnic, isValidMobile, isValidPlate, maskIdNumber, normalizePlate } from '@/lib/validation';

import { decryptId, encryptId, hashId as hashDriverId } from './crypto';
import { db, nextId, type DbAlert, type DbAudit, type DbEquipment, type DbPass, type DbUser, type DbVisit } from './db';
import { pushTransport } from './push';
import { hrefForTarget } from '@/lib/alertLinks';

export const MOCK_API_BASE = 'https://api.visitorpro.mock/v1';

const LOCKOUT_AFTER = 5;
const LOCKOUT_MS = 15 * 60_000;
// Milestone 8: reset links last 30 minutes (the canvas says so); three requests per email per 15 minutes.
const RESET_TOKEN_MS = 30 * 60_000;
const RESET_WINDOW_MS = 15 * 60_000;
const RESET_REQUESTS_PER_WINDOW = 3;

type Params = Record<string, string | readonly string[] | undefined>;

// ---------- helpers ----------

function json(body: JsonBodyType, status = 200) {
  return HttpResponse.json(body, { status });
}

function fail(status: number, code: S.ErrorCode, message: string) {
  return HttpResponse.json({ code, message } satisfies S.ErrorBody, { status });
}

function param(params: Params, name: string): string {
  const v = params[name];
  return typeof v === 'string' ? v : '';
}

function nowIso() {
  return new Date().toISOString();
}

async function readBody<T>(request: Request): Promise<Partial<T>> {
  try {
    const body: unknown = await request.json();
    return body && typeof body === 'object' ? (body as Partial<T>) : {};
  } catch {
    return {};
  }
}

function paginate<T>(items: T[], url: URL): S.Page<T> {
  const limit = Math.min(Math.max(Number(url.searchParams.get('limit') ?? 20) || 20, 1), 100);
  const start = Math.max(Number(url.searchParams.get('cursor') ?? 0) || 0, 0);
  const slice = items.slice(start, start + limit);
  const next = start + limit < items.length ? String(start + limit) : null;
  return { items: slice, nextCursor: next };
}

function issueTokens(userId: string): S.AuthTokens {
  const accessToken = `at_${nextId('t')}_${userId}`;
  const refreshToken = `rt_${nextId('t')}_${userId}`;
  db.current.accessTokens.set(accessToken, userId);
  db.current.refreshTokens.set(refreshToken, userId);
  return { accessToken, refreshToken, expiresIn: 900 };
}

function publicUser(u: DbUser): S.User {
  return { id: u.id, username: u.username, name: u.name, email: u.email, phone: u.phone, avatarUrl: u.avatarUrl, title: u.title, avatarPreset: u.avatarPreset };
}

/** Revokes every session of a user (UC-04: disabling logs the person out of all devices). */
function revokeSessions(userId: string, reason: S.ErrorCode) {
  for (const [token, uid] of [...db.current.refreshTokens]) {
    if (uid !== userId) continue;
    db.current.refreshTokens.delete(token);
    db.current.revokedRefreshTokens.set(token, reason);
  }
  for (const [token, uid] of [...db.current.accessTokens]) if (uid === userId) db.current.accessTokens.delete(token);
}

function toJoinRequest(j: (typeof db.current.joinRequests)[number]): S.JoinRequest {
  return { ...j, orgName: db.current.orgs.find((o) => o.id === j.orgId)?.name ?? j.orgName };
}

function publicVisit(v: DbVisit): S.Visit {
  const { idNumberFull: _omit, photoKey: _photo, idImageKey: _idImage, inSyncedAt: _in, outSyncedAt: _out, inGate: _ig, outGate: _og, email: _email, consentVersion: _cv, ...rest } = v;
  return rest;
}

function audit(orgId: string, actor: DbUser, action: string, type: S.AuditType, targetType: string, targetId: string, summary: string) {
  db.current.audit.unshift({ id: nextId('a'), orgId, actorId: actor.id, actorName: actor.name, action, type, targetType, targetId, summary, at: nowIso() });
}

/** Active members of an organization whose role allows the action (everyone when null). */
function membersWho(orgId: string, action: Action | null): string[] {
  return db.current.memberships.filter((m) => m.orgId === orgId && m.active && (!action || can(m.role, action))).map((m) => m.userId);
}

/** Sends a push to every registered phone of these members (mock delivery, see push.ts). */
function pushTo(userIds: string[], title: string, body: string, data: S.PushData) {
  for (const d of db.current.devices) {
    if (!userIds.includes(d.userId)) continue;
    const p = { userId: d.userId, token: d.token, title, body, data, at: nowIso() };
    db.current.pushes.push(p);
    pushTransport.deliver?.(p);
  }
}

/** Raises an alert for the members it is for, and pushes it to their phones. */
function alert(orgId: string, type: S.AlertType, target: S.AlertTarget, title: string, body: string, audience: Action | null = null): DbAlert {
  const a: DbAlert = { id: nextId('al'), orgId, type, targetId: target.id ?? '', target, title, body, at: nowIso(), readBy: {}, audience };
  db.current.alerts.unshift(a);
  pushTo(membersWho(orgId, audience), title, body, { url: hrefForTarget(target), orgId, alertId: a.id, type });
  return a;
}

function publicAlert(a: DbAlert, userId: string): S.Alert {
  const { orgId: _o, readBy, audience: _a, ...rest } = a;
  return { ...rest, readAt: readBy[userId] ?? null };
}

function alertsFor(orgId: string, role: Role): DbAlert[] {
  return db.current.alerts.filter((a) => a.orgId === orgId && (!a.audience || can(role, a.audience)));
}

/**
 * The overstay worker (PRD: overdue-pass alerts). A visitor still on site after the pass window
 * ends becomes overstay; the alert is raised once per visit, when the organization's setting is on.
 */
/** The first time the clock shows `hhmm` after `fromIso` (the end of the day a pass was issued on). */
export function endOfDayAfter(fromIso: string, hhmm: string): Date {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(fromIso);
  const deadline = new Date(d);
  deadline.setHours(h ?? 20, m ?? 0, 0, 0);
  if (deadline.getTime() <= d.getTime()) deadline.setDate(deadline.getDate() + 1);
  return deadline;
}

/**
 * End of day (PRD section 5 edge case: a vehicle leaves without a return check): a pass still out on
 * site after the end-of-day time of the day it was issued is flagged, with one alert to the gate.
 */
function sweepEndOfDay(orgId: string) {
  const endOfDay = db.current.settings[orgId]?.endOfDay ?? '20:00';
  for (const e of db.current.equipment) {
    if (e.orgId !== orgId || e.status !== 'out_on_site' || e.endOfDayFlaggedAt) continue;
    if (Date.now() <= endOfDayAfter(e.createdAt, endOfDay).getTime()) continue;
    e.endOfDayFlaggedAt = nowIso();
    alert(orgId, 'unreturned', { type: 'equipment', id: e.id }, `${e.number} still out after end of day`, `${e.plate} · ${e.driverName}. Do the return check or follow up.`, 'equipment.verify');
  }
}

function sweepOverstays(orgId: string) {
  const alertsOn = db.current.settings[orgId]?.overstayAlerts !== false;
  for (const v of db.current.visits) {
    if (v.orgId !== orgId || (v.status !== 'on_site' && v.status !== 'overstay')) continue;
    const pass = db.current.passes.find((p) => p.visitId === v.id);
    if (!pass || Date.parse(pass.validTo) >= Date.now()) continue;
    v.status = 'overstay';
    if (v.overstayAlertedAt || !alertsOn) continue;
    v.overstayAlertedAt = nowIso();
    alert(orgId, 'overstay', { type: 'visit', id: v.id }, `${v.visitor.name} overstayed`, 'The pass expired and the visitor is still on site.');
  }
}

function firstName(name: string) {
  return name.split(' ')[0] ?? name;
}

function authenticate(request: Request): DbUser | Response {
  const header = request.headers.get('Authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const userId = token ? db.current.accessTokens.get(token) : undefined;
  const user = userId ? db.current.users.find((u) => u.id === userId) : undefined;
  return user ?? fail(401, 'unauthorized', 'Missing or expired access token');
}

type OrgCtx = {
  request: Request;
  url: URL;
  params: Params;
  user: DbUser;
  org: S.Organization;
  role: Role;
  siteId: string | null;
  body: Record<string, unknown>;
};

type RouteOptions = {
  /** The caller's role must allow this action (fully or limited). */
  action?: Action;
  /** Or: the caller's role must be one of these (PRD section 11 role column). */
  roles?: Role[];
};

/**
 * Wraps an org-scoped handler: authentication, X-Org-Id membership, role check,
 * idempotency for writes and JSON body parsing.
 */
function orgRoute(options: RouteOptions, handler: (ctx: OrgCtx) => Response | Promise<Response>) {
  return async ({ request, params }: { request: Request; params: Params }) => {
    const user = authenticate(request);
    if (user instanceof Response) return user;
    const orgId = request.headers.get('X-Org-Id');
    const org = db.current.orgs.find((o) => o.id === orgId);
    const membership = db.current.memberships.find((m) => m.userId === user.id && m.orgId === orgId);
    if (!org || !membership) return fail(403, 'wrong_org', 'You are not a member of this organization');
    if (!membership.active) return fail(403, 'member_disabled', 'Your access to this organization was turned off by an admin');
    if (options.action && !can(membership.role, options.action)) return fail(403, 'forbidden', 'Your role does not allow this action');
    if (options.roles && !options.roles.includes(membership.role)) return fail(403, 'forbidden', 'Your role does not allow this action');
    sweepOverstays(org.id);
    sweepEndOfDay(org.id);
    return withIdempotency(request, user.id, async () =>
      handler({
        request,
        url: new URL(request.url),
        params,
        user,
        org,
        role: membership.role,
        siteId: membership.siteId,
        body: request.method === 'GET' ? {} : await readBody<Record<string, unknown>>(request),
      }),
    );
  };
}

/** Rule 4: writes need an Idempotency-Key; repeating a key returns the stored response. */
async function withIdempotency(request: Request, scope: string, run: () => Promise<Response>): Promise<Response> {
  if (request.method === 'GET') return run();
  const key = request.headers.get('Idempotency-Key');
  if (!key) return fail(400, 'idempotency_key_required', 'Writes need an Idempotency-Key header');
  const cacheKey = `${scope}:${key}`;
  const cached = db.current.idempotency.get(cacheKey);
  if (cached) return HttpResponse.json(cached.body as JsonBodyType, { status: cached.status, headers: { 'Idempotent-Replay': 'true' } });
  const res = await run();
  if (res.status < 500) {
    const body: unknown = res.status === 204 ? null : await res.clone().json().catch(() => null);
    db.current.idempotency.set(cacheKey, { status: res.status, body });
  }
  return res;
}

/** Public routes have no user yet: scope their idempotency keys by route. */
function publicScope(request: Request) {
  return `public:${new URL(request.url).pathname}`;
}

const url = (path: string) => `${MOCK_API_BASE}${path}`;
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

function visitsFor(orgId: string) {
  return db.current.visits.filter((v) => v.orgId === orgId);
}

function onWatchlist(orgId: string, name: string, idNumber: string | null) {
  return db.current.watchlist.find(
    (w) =>
      w.orgId === orgId &&
      ((w.idNumberFull && idNumber && w.idNumberFull === idNumber) || (w.name && w.name.toLowerCase() === name.toLowerCase())),
  );
}

const visitFilters: S.VisitStatusFilter[] = ['all', 'on_site', 'expected', 'left', 'overstay'];

/** On site counts everyone inside, overstays included; Overstay is the subset whose pass expired. */
function matchesFilter(v: DbVisit, f: S.VisitStatusFilter): boolean {
  if (f === 'on_site') return v.status === 'on_site' || v.status === 'overstay';
  if (f === 'all') return true;
  return v.status === f;
}

function matchesSearch(v: DbVisit, q: string): boolean {
  return !q || [v.visitor.name, v.visitor.company, v.passNumber ?? ''].some((f) => f.toLowerCase().includes(q));
}

/** W2: the from/to window of a visits query; null when a bound is not a date or from is not before to. */
function visitWindow(u: URL): ((v: DbVisit) => boolean) | null {
  const bound = (name: string) => {
    const raw = u.searchParams.get(name);
    if (!raw) return undefined;
    const t = Date.parse(raw);
    return Number.isFinite(t) ? t : NaN;
  };
  const from = bound('from');
  const to = bound('to');
  if (Number.isNaN(from) || Number.isNaN(to) || (from !== undefined && to !== undefined && from >= to)) return null;
  return (v) => {
    const at = Date.parse(v.inAt ?? v.expectedAt ?? v.outAt ?? '');
    if (from === undefined && to === undefined) return true;
    return Number.isFinite(at) && (from === undefined || at >= from) && (to === undefined || at < to);
  };
}

const visitTime = (v: DbVisit) => Date.parse(v.inAt ?? v.expectedAt ?? v.outAt ?? '') || 0;

function isToday(iso: string): boolean {
  return new Date(iso).toDateString() === new Date().toDateString();
}

const normalizePhone = (p: string) => p.replace(/[^\d]/g, '').replace(/^0/, '92');

/** Stand-in for the server's keyed hash of an ID number: duplicates are compared without the plain number. */
function hashId(idNumber: string): string | null {
  const digits = idNumber.replace(/[^\dA-Za-z]/g, '').toUpperCase();
  if (!digits) return null;
  let h = 0;
  for (const ch of digits) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `h${h.toString(16)}:${digits.length}`;
}

function openEquipmentFor(visitId: string) {
  return db.current.equipment.find((e) => e.visitId === visitId && e.status === 'out_on_site') ?? null;
}

/** A local time sent by the phone: kept when it is a real time, not in the future. */
function localTime(value: unknown): string | null {
  const at = typeof value === 'string' ? Date.parse(value) : NaN;
  if (Number.isNaN(at) || at > Date.now() + 60_000) return null;
  return new Date(at).toISOString();
}

function toDetail(v: DbVisit): S.VisitDetail {
  const events: S.VisitEvent[] = [];
  const registeredBy = db.current.users.find((u) => u.id === v.registeredById)?.name ?? null;
  if (v.expectedAt && v.status === 'expected') events.push({ type: 'expected', at: v.expectedAt, byName: v.hostName, syncedAt: null });
  if (v.inAt) events.push({ type: 'registered', at: v.inAt, byName: registeredBy, syncedAt: null });
  if (v.inAt) events.push({ type: 'checked_in', at: v.inAt, byName: null, syncedAt: v.inSyncedAt ?? null, gateName: siteName(v.orgId, v.inGate) });
  for (const a of db.current.audit) {
    if (a.targetId !== v.id) continue;
    if (a.action === 'id.view') events.push({ type: 'id_viewed', at: a.at, byName: a.actorName, syncedAt: null });
    if (a.action === 'watchlist.override') events.push({ type: 'watchlist_override', at: a.at, byName: a.actorName, syncedAt: null });
  }
  const pass = db.current.passes.find((p) => p.visitId === v.id);
  if (v.status === 'overstay' && pass) events.push({ type: 'overstay', at: pass.validTo, byName: null, syncedAt: null });
  if (v.outAt) events.push({ type: 'checked_out', at: v.outAt, byName: null, syncedAt: v.outSyncedAt ?? null, gateName: siteName(v.orgId, v.outGate) });
  events.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const open = openEquipmentFor(v.id);
  return {
    ...publicVisit(v),
    timeline: events,
    pass: pass ? publicPass(pass) : null,
    photoKey: v.photoKey,
    idImageKey: v.idImageKey,
    openEquipment: open ? { id: open.id, number: open.number } : null,
    equipment: db.current.equipment
      .filter((e) => e.visitId === v.id)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .map((e) => ({ id: e.id, number: e.number, status: e.status })),
  };
}

/** Early arrivals (UC-06): a pass scans as valid this long before its window opens. */
export const EARLY_ARRIVAL_MS = 2 * 3_600_000;

/** The pass as the API returns it: never the one-time code. */
function publicPass(p: DbPass): S.Pass {
  return { id: p.id, orgId: p.orgId, visitId: p.visitId, number: p.number, qrToken: p.qrToken, siteId: p.siteId, validFrom: p.validFrom, validTo: p.validTo, status: effectiveStatus(p) };
}

/** An active pass whose window has ended reads as expired. */
function effectiveStatus(p: DbPass): S.PassStatus {
  return p.status === 'active' && Date.parse(p.validTo) < Date.now() ? 'expired' : p.status;
}

function siteName(orgId: string, siteId: string | null | undefined): string | null {
  if (!siteId) return null;
  return db.current.orgs.find((o) => o.id === orgId)?.sites.find((s) => s.id === siteId)?.name ?? null;
}

function passItem(p: DbPass): S.PassListItem {
  const v = db.current.visits.find((x) => x.id === p.visitId);
  return { ...publicPass(p), visitorName: v?.visitor.name ?? '', company: v?.visitor.company || null, hostName: v?.hostName ?? null, visitStatus: v?.status ?? 'expected' };
}

const CHANNEL_NAME: Record<S.InviteChannel, string> = { whatsapp: 'WhatsApp', sms: 'SMS', email: 'email' };

/** Visits whose pass can still be sent: expected (invites) and on site (walk-ins keep the pass to leave). */
const sendable = (v: DbVisit | undefined): v is DbVisit => !!v && (v.status === 'expected' || v.status === 'on_site');

/** Channels a pass can be sent by: the phone always, email when the visitor gave an address. */
function resendChannels(v: DbVisit | undefined): S.InviteChannel[] {
  if (!sendable(v)) return [];
  return v.email ? ['whatsapp', 'sms', 'email'] : ['whatsapp', 'sms'];
}

function passDetail(orgId: string, p: DbPass): S.PassDetail {
  const v = db.current.visits.find((x) => x.id === p.visitId);
  const active = effectiveStatus(p) === 'active';
  return {
    ...passItem(p),
    siteName: siteName(orgId, p.siteId) ?? '',
    purpose: v?.purpose ?? '',
    deliveredVia: p.deliveredVia ?? null,
    issuedById: v?.registeredById ?? null,
    resendChannels: active ? resendChannels(v) : [],
    revokedReason: p.status === 'revoked' ? (p.revokedReason ?? null) : null,
    revokedByName: p.status === 'revoked' ? (db.current.users.find((u) => u.id === p.revokedBy)?.name ?? null) : null,
  };
}

/**
 * The scan rules (FR-12, UC-07, UC-09), in order: unknown, blocked (revoked or watchlist), visit over,
 * visitor on site (valid, to check out), window ended, too early, other site, valid (to check in).
 * A null site means the member works at every site of the organization.
 */
function scanOutcome(ctx: OrgCtx, pass: DbPass | undefined, siteId: string | null): S.ScanResult {
  const none = { action: null, blockedBy: null } as const;
  if (!pass || pass.orgId !== ctx.org.id) return { result: 'not_found', pass: null, visit: null, ...none };
  const visitRow = db.current.visits.find((v) => v.id === pass.visitId) ?? null;
  const out = { pass: publicPass(pass), visit: visitRow ? publicVisit(visitRow) : null };
  if (pass.status === 'revoked') return { result: 'blocked', ...out, action: null, blockedBy: 'revoked' };
  if (visitRow && onWatchlist(ctx.org.id, visitRow.visitor.name, visitRow.idNumberFull)) return { result: 'blocked', ...out, action: null, blockedBy: 'watchlist' };
  if (!visitRow || visitRow.status === 'left' || visitRow.status === 'declined') return { result: 'used', ...out, ...none };
  if (siteId && pass.siteId !== siteId) return { result: 'wrong_site', ...out, ...none };
  // A visitor on site (or overstaying) scans to leave, whatever the window.
  if (visitRow.status === 'on_site' || visitRow.status === 'overstay') return { result: 'valid', ...out, action: 'check_out', blockedBy: null };
  if (pass.status !== 'active' || Date.parse(pass.validTo) < Date.now()) return { result: 'expired', ...out, ...none };
  if (Date.parse(pass.validFrom) - EARLY_ARRIVAL_MS > Date.now()) return { result: 'not_yet_valid', ...out, ...none };
  return { result: 'valid', ...out, action: 'check_in', blockedBy: null };
}

/** The gate a check-in or check-out happened at: a site of the organization, or not recorded. */
function gateOf(org: S.Organization, gate: unknown): string | null {
  return typeof gate === 'string' && org.sites.some((x) => x.id === gate) ? gate : null;
}

/** A watchlisted visitor at the gate raises one alert per visit (UC-05: alert a guard). */
function alertBlockedScan(ctx: OrgCtx, r: S.ScanResult): S.ScanResult {
  const v = r.visit;
  if (r.blockedBy === 'watchlist' && v && !db.current.alerts.some((a) => a.type === 'watchlist' && a.targetId === v.id)) {
    alert(ctx.org.id, 'watchlist', { type: 'visit', id: v.id }, `Watchlist match at the gate: ${v.visitor.name}`, `${firstName(ctx.user.name)} scanned the pass of a visitor on the watchlist.`);
  }
  return r;
}

const WATCH_REASONS: Record<S.WatchlistReason, string> = {
  banned: 'Banned by management',
  failed_id: 'Failed ID check',
  safety: 'Safety incident',
  other: 'Other',
};

function publicWatch(w: (typeof db.current.watchlist)[number]): S.WatchlistEntry {
  const { orgId: _o, idNumberFull: _i, ...rest } = w;
  return { ...rest, createdByName: db.current.users.find((u) => u.id === w.createdBy)?.name ?? '' };
}

function publicRequest(r: (typeof db.current.requests)[number]): S.VisitorRequest {
  const { orgId: _o, phone: _p, hostId: _h, siteId: _s, decidedBy, ...rest } = r;
  return { ...rest, decidedByName: db.current.users.find((u) => u.id === decidedBy)?.name ?? null };
}

const EQ_TAB_STATUS: Record<S.EquipmentTab, S.EquipmentStatus> = { out: 'out_on_site', verified: 'verified', issues: 'issue' };
export const EQ_MAX_QTY = 999;
export const EQ_MAX_PEOPLE = 20;

function equipmentOf(orgId: string, id: string): DbEquipment | undefined {
  return db.current.equipment.find((e) => e.orgId === orgId && e.id === id);
}

/** Search by plate (any spacing: "lea 5521" finds LEA-5521), driver or pass number. */
function equipmentMatching(orgId: string, q: string | null): DbEquipment[] {
  const text = (q ?? '').trim().toLowerCase();
  const plate = normalizePlate(text);
  return db.current.equipment.filter(
    (e) => e.orgId === orgId && (!text || e.driverName.toLowerCase().includes(text) || e.number.toLowerCase().includes(text) || (!!plate && e.plate.includes(plate))),
  );
}

function publicEquipment(e: DbEquipment): S.EquipmentPass {
  const { driverIdCipher: _c, driverIdHash: _h, createdById: _b, mismatchAlertedAt: _m, ...rest } = e;
  return rest;
}

function scenarioDetailsOf(v: unknown): Record<string, string> | null {
  if (!v || typeof v !== 'object') return null;
  const out = Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, x]) => typeof x === 'string' && x.trim()).map(([k, x]) => [k, (x as string).trim()]));
  return Object.keys(out).length ? out : null;
}

function passMatches(p: DbPass, filter: S.PassStatusFilter, q: string): boolean {
  if (filter !== 'all' && effectiveStatus(p) !== filter) return false;
  if (!q) return true;
  const v = db.current.visits.find((x) => x.id === p.visitId);
  return [p.number, v?.visitor.name, v?.visitor.company].some((f) => f?.toLowerCase().includes(q));
}

const PASS_FILTERS: readonly S.PassStatusFilter[] = ['all', 'active', 'used', 'expired', 'revoked'];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_MS = 24 * 3_600_000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/**
 * GET /reports. Daily: today so far, by two-hour slot, against yesterday. Weekly: the last 7 days by
 * day, against the 7 before. Monthly: the last 30 days in 6-day blocks, against the 30 before.
 */
export function buildReport(orgId: string, range: S.ReportRange, now: Date): S.Report {
  const today = startOfDay(now);
  const days = range === 'daily' ? 1 : range === 'weekly' ? 7 : 30;
  const from = today - (days - 1) * DAY_MS;
  const to = range === 'daily' ? now.getTime() : today + DAY_MS;
  const prevFrom = from - days * DAY_MS;
  const vs = visitsFor(orgId);
  const reqs = db.current.requests.filter((r) => r.orgId === orgId);
  const within = (iso: string | null | undefined, a: number, b: number) => !!iso && Date.parse(iso) >= a && Date.parse(iso) < b;
  const totals = (a: number, b: number): S.ReportTotals => ({
    visitors: vs.filter((v) => v.status !== 'declined' && within(v.inAt ?? v.expectedAt, a, b)).length,
    checkedIn: vs.filter((v) => within(v.inAt, a, b)).length,
    checkedOut: vs.filter((v) => within(v.outAt, a, b)).length,
    pending: reqs.filter((r) => r.status === 'pending' && within(r.requestedAt, a, b)).length,
  });
  const inTimes = vs.flatMap((v) => (v.inAt ? [Date.parse(v.inAt)] : []));
  let traffic: S.Report['traffic'];
  if (range === 'daily') {
    traffic = ['8a', '10a', '12p', '2p', '4p', '6p', '8p', '10p'].map((label, i) => ({
      label,
      count: inTimes.filter((t) => t >= from && t < to && Math.floor((new Date(t).getHours() - 8) / 2) === i).length,
    }));
  } else {
    const bucket = range === 'weekly' ? 1 : 6;
    traffic = Array.from({ length: days / bucket }, (_, i) => {
      const a = from + i * bucket * DAY_MS;
      const d = new Date(a);
      return { label: range === 'weekly' ? WEEKDAYS[d.getDay()]! : `${d.getDate()} ${MONTHS[d.getMonth()]}`, count: inTimes.filter((t) => t >= a && t < a + bucket * DAY_MS).length };
    });
  }
  return {
    range,
    from: new Date(from).toISOString(),
    to: new Date(to).toISOString(),
    totals: totals(from, to),
    // Daily compares with the whole of yesterday; the longer ranges with the same length before.
    previous: totals(prevFrom, from),
    traffic,
  };
}

/** W5: the organization's playbook; an edit made for another type is kept but not used. */
function orgPlaybook(org: S.Organization): S.OrgPlaybook {
  const base = getPlaybook(org.type);
  const own = db.current.playbooks[org.id];
  if (!own || own.baseType !== org.type) return { playbook: base, customized: false, updatedAt: null, updatedByName: null };
  return { playbook: { ...base, ...own.edit }, customized: true, updatedAt: own.updatedAt, updatedByName: own.updatedByName };
}

/** The API's playbook checks (backend src/playbooks), returning the trimmed edit or what is wrong. */
export function checkPlaybook(body: unknown): S.UpdatePlaybookInput | string {
  const b = body as Partial<S.UpdatePlaybookInput>;
  const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim().length > 0 && v.trim().length <= max ? v.trim() : null);
  const list = (v: unknown, min: number, what: string): string[] | string => {
    if (!Array.isArray(v)) return `${what}s must be a list`;
    const out = v.map((x) => text(x, 60));
    if (out.some((x) => x === null)) return `${what} must be 1 to 60 characters`;
    if (out.length < min) return `Keep at least ${min} ${what.toLowerCase()}`;
    if (out.length > 20) return `At most 20 ${what.toLowerCase()}s`;
    if (new Set(out.map((x) => x!.toLowerCase())).size !== out.length) return `${what}s are listed twice`;
    return out as string[];
  };
  const purposes = list(b.purposes, 1, 'Visit purpose');
  if (typeof purposes === 'string') return purposes;
  const equipmentPurposes = list(b.equipmentPurposes, 0, 'Equipment purpose');
  if (typeof equipmentPurposes === 'string') return equipmentPurposes;
  if (!Array.isArray(b.rules) || b.rules.length > 12) return 'At most 12 house rules';
  const rules = b.rules.map((r) => ({ label: text(r?.label, 40), value: text(r?.value, 120) }));
  if (rules.some((r) => !r.label || !r.value)) return 'Each house rule needs a name and a rule';
  if (!Array.isArray(b.scenarios) || b.scenarios.length < 1 || b.scenarios.length > 20) return 'Keep 1 to 20 scenarios';
  const scenarios: S.UpdatePlaybookInput['scenarios'] = [];
  for (const sc of b.scenarios) {
    const name = text(sc?.name, 60);
    if (!name || typeof sc.id !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,39}$/.test(sc.id)) return 'Each scenario needs a name';
    if (!Array.isArray(sc.fields) || sc.fields.length > 8 || !Array.isArray(sc.checklist) || sc.checklist.length > 12) return 'At most 8 fields and 12 checklist items a scenario';
    const fields = sc.fields.map((f) => ({ label: text(f?.label, 40), placeholder: typeof f?.placeholder === 'string' ? f.placeholder.trim().slice(0, 60) : '' }));
    const checklist = sc.checklist.map((c) => text(c, 120));
    if (fields.some((f) => !f.label) || checklist.some((c) => !c)) return 'Fields and checklist items cannot be empty';
    scenarios.push({ id: sc.id, name, description: String(sc.description ?? '').trim().slice(0, 160), equipmentPass: sc.equipmentPass === true, fields: fields as { label: string; placeholder: string }[], checklist: checklist as string[] });
  }
  const names = scenarios.map((x) => x.name.toLowerCase());
  if (new Set(names).size !== names.length || new Set(scenarios.map((x) => x.id)).size !== scenarios.length) return 'Scenarios are listed twice';
  return { purposes, equipmentPurposes, rules: rules as { label: string; value: string }[], scenarios };
}

const REPORT_RANGES: readonly S.ReportRange[] = ['daily', 'weekly', 'monthly'];

function schedulesOf(orgId: string): S.ReportSchedule[] {
  const saved = db.current.reportSchedules[orgId] ?? [];
  return REPORT_RANGES.map((range) => saved.find((x) => x.range === range) ?? { range, enabled: false, recipients: [], nextRunAt: null, lastSentAt: null });
}

/** The next 07:00 (local) that starts a day, a week (Monday) or a month, as the API plans it. */
export function nextReportRun(range: S.ReportRange, now: Date): Date {
  const at = new Date(now.getFullYear(), now.getMonth(), range === 'monthly' ? 1 : now.getDate(), 7);
  if (range === 'weekly') at.setDate(at.getDate() - ((at.getDay() + 6) % 7));
  if (at > now) return at;
  if (range === 'daily') at.setDate(at.getDate() + 1);
  else if (range === 'weekly') at.setDate(at.getDate() + 7);
  else at.setMonth(at.getMonth() + 1);
  return at;
}

/** W4: the audit filters (type, words, time window) shared by the list and the export. */
function auditRows(orgId: string, u: URL): DbAudit[] | Response {
  const type = u.searchParams.get('type');
  const words = (u.searchParams.get('q') ?? '').trim().toLowerCase();
  const bound = (name: 'from' | 'to') => {
    const raw = u.searchParams.get(name);
    if (!raw) return null;
    const t = Date.parse(raw);
    return Number.isFinite(t) ? t : NaN;
  };
  const from = bound('from');
  const to = bound('to');
  if (Number.isNaN(from) || Number.isNaN(to)) return fail(400, 'validation', 'from and to must be dates and times (ISO 8601)');
  return db.current.audit.filter(
    (a) =>
      a.orgId === orgId &&
      (!type || a.type === type) &&
      (from === null || Date.parse(a.at) >= from) &&
      (to === null || Date.parse(a.at) < to) &&
      (!words || [a.summary, a.actorName, a.action].some((x) => x.toLowerCase().includes(words))),
  );
}

function countAdmins(orgId: string) {
  return db.current.memberships.filter((m) => m.orgId === orgId && m.role === 'admin' && m.active).length;
}

function toMember(m: (typeof db.current.memberships)[number]): S.Member {
  const u = db.current.users.find((x) => x.id === m.userId);
  return { userId: m.userId, username: u?.username ?? '', name: u?.name ?? '', role: m.role, siteId: m.siteId, active: m.active };
}

function newPass(orgId: string, visit: DbVisit, validFrom: string): DbPass {
  const number = `VP-${String(db.current.passes.length + 470).padStart(4, '0')}`;
  const pass = {
    id: nextId('p'),
    orgId,
    visitId: visit.id,
    number,
    qrToken: `qr.${visit.id}.signed`,
    siteId: visit.siteId,
    validFrom,
    validTo: new Date(new Date(validFrom).getTime() + 10 * 3_600_000).toISOString(),
    status: 'active' as const,
    oneTimeCode: String(100000 + (db.current.seq % 900000)),
    deliveredVia: null,
  } satisfies DbPass;
  db.current.passes.push(pass);
  visit.passNumber = number;
  return pass;
}

// ---------- handlers ----------

/** Like the server with PHONE_MESSAGES=device: WhatsApp and SMS invites come back for the phone to send. */
function shareFor(channel: S.InviteChannel, phone: string, text: string): S.ShareMessage | null {
  return channel === 'email' ? null : { channel, phone: phone.replace(/\s/g, ''), text };
}

export const handlers = [
  // ----- Auth -----
  http.post(url('/auth/signup'), async ({ request }) =>
    withIdempotency(request, publicScope(request), async () => {
      const b = await readBody<S.SignupInput>(request);
      const username = str(b.username).toLowerCase();
      const email = str(b.email).toLowerCase();
      if (!/^[a-z0-9._]{3,30}$/.test(username) || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || str(b.password).length < 8 || !str(b.name)) {
        return fail(400, 'validation', 'Username, email, name and a password of 8 or more characters are required');
      }
      if (db.current.users.some((u) => u.username === username)) return fail(409, 'username_taken', 'That username is taken');
      if (db.current.users.some((u) => u.email === email)) return fail(409, 'email_taken', 'That email is already registered');
      const user: DbUser = { id: nextId('u'), username, email, name: str(b.name), phone: str(b.phone) || null, avatarUrl: null, title: null, avatarPreset: null, password: str(b.password), failedLogins: 0, lockedUntil: null };
      db.current.users.push(user);
      return json({ user: publicUser(user), tokens: issueTokens(user.id) } satisfies S.AuthResponse, 201);
    }),
  ),

  http.post(url('/auth/login'), async ({ request }) =>
    withIdempotency(request, publicScope(request), async () => {
      const b = await readBody<S.LoginInput>(request);
      const user = db.current.users.find((u) => u.username === str(b.username).toLowerCase());
      if (user?.lockedUntil && user.lockedUntil > Date.now()) return fail(423, 'locked_out', 'Too many failed tries');
      if (!user || user.password !== b.password) {
        if (user) {
          user.failedLogins += 1;
          // The fifth wrong password locks the account (FR-01).
          if (user.failedLogins >= LOCKOUT_AFTER) {
            user.lockedUntil = Date.now() + LOCKOUT_MS;
            return fail(423, 'locked_out', 'Too many failed tries');
          }
        }
        return fail(401, 'unauthorized', 'Wrong username or password');
      }
      const memberships = db.current.memberships.filter((m) => m.userId === user.id);
      if (memberships.length > 0 && memberships.every((m) => !m.active)) {
        return fail(403, 'member_disabled', 'An admin turned off your access');
      }
      user.failedLogins = 0;
      user.lockedUntil = null;
      return json({ user: publicUser(user), tokens: issueTokens(user.id) } satisfies S.AuthResponse);
    }),
  ),

  // Sign in with Google. The mock takes "mock-google:<email>" as the ID token (no Google here); like
  // the server, it never takes over an account by its email.
  http.post(url('/auth/google'), async ({ request }) =>
    withIdempotency(request, publicScope(request), async () => {
      const b = await readBody<S.GoogleSignInInput>(request);
      const email = /^mock-google:([^@\s]+@[^@\s]+\.[^@\s]+)$/.exec(str(b.idToken))?.[1]?.toLowerCase();
      if (!email) return fail(401, 'invalid_google_token', 'Google sign-in failed; try again');
      const linked = db.current.users.find((u) => u.googleEmail === email);
      if (linked) return json({ user: publicUser(linked), tokens: issueTokens(linked.id), created: false } satisfies S.GoogleAuthResponse);
      if (db.current.users.some((u) => u.email === email)) {
        return fail(409, 'account_exists', 'An account already uses this email. Log in with your username and password, then connect Google from your profile.');
      }
      let username = email.split('@')[0]!.replace(/[^a-z0-9._]/g, '').slice(0, 24).padEnd(3, '0');
      while (db.current.users.some((u) => u.username === username)) username = `${username.slice(0, 24)}${Math.floor(100 + Math.random() * 900)}`;
      const user: DbUser = { id: nextId('u'), username, email, name: email.split('@')[0]!, phone: null, avatarUrl: null, title: null, avatarPreset: null, password: `nopw-${Math.random()}`, failedLogins: 0, lockedUntil: null, googleEmail: email };
      db.current.users.push(user);
      return json({ user: publicUser(user), tokens: issueTokens(user.id), created: true } satisfies S.GoogleAuthResponse);
    }),
  ),

  http.post(url('/me/google'), async ({ request }) => {
    const me = authenticate(request);
    if (me instanceof Response) return me;
    return withIdempotency(request, me.id, async () => {
      const b = await readBody<S.GoogleSignInInput>(request);
      const email = /^mock-google:(.+)$/.exec(str(b.idToken))?.[1]?.toLowerCase();
      if (!email) return fail(401, 'invalid_google_token', 'Google sign-in failed; try again');
      if (db.current.users.some((u) => u.googleEmail === email && u.id !== me.id)) return fail(409, 'identity_taken', 'This Google account is connected to another VisitorPro account');
      me.googleEmail = email;
      return new HttpResponse(null, { status: 204 });
    });
  }),

  http.post(url('/auth/refresh'), async ({ request }) =>
    withIdempotency(request, publicScope(request), async () => {
      const b = await readBody<{ refreshToken: string }>(request);
      const userId = db.current.refreshTokens.get(str(b.refreshToken));
      const revoked = db.current.revokedRefreshTokens.get(str(b.refreshToken));
      if (revoked === 'member_disabled') return fail(403, 'member_disabled', 'An admin turned off your access');
      if (!userId) return fail(401, 'unauthorized', 'Refresh token is not valid');
      // Rotation: the used refresh token stops working.
      db.current.refreshTokens.delete(str(b.refreshToken));
      return json(issueTokens(userId) satisfies S.AuthTokens);
    }),
  ),

  http.post(url('/auth/logout'), async ({ request }) => {
    const user = authenticate(request);
    if (user instanceof Response) return user;
    return withIdempotency(request, user.id, async () => {
      const b = await readBody<{ refreshToken: string }>(request);
      db.current.refreshTokens.delete(str(b.refreshToken));
      const token = (request.headers.get('Authorization') ?? '').slice(7);
      db.current.accessTokens.delete(token);
      return new HttpResponse(null, { status: 204 });
    });
  }),

  // Contract additions for Milestone 2 (not in PRD section 11).
  http.post(url('/auth/change-password'), async ({ request }) => {
    const user = authenticate(request);
    if (user instanceof Response) return user;
    return withIdempotency(request, user.id, async () => {
      const b = await readBody<S.ChangePasswordInput>(request);
      if (b.currentPassword !== user.password) return fail(400, 'wrong_password', 'Your current password is not right');
      if (str(b.newPassword).length < 8) return fail(400, 'validation', 'The new password needs at least 8 characters');
      user.password = str(b.newPassword);
      return new HttpResponse(null, { status: 204 });
    });
  }),

  // Milestone 8: forgot password (FR-02). The answer never says whether the email has an account.
  http.post(url('/auth/password/forgot'), async ({ request }) =>
    withIdempotency(request, publicScope(request), async () => {
      const b = await readBody<{ email?: unknown; username?: unknown }>(request);
      // Like the real API: exactly one of email or username; an unknown username gets the same 202.
      if ((b.email === undefined) === (b.username === undefined)) return fail(400, 'validation', 'Send an email or a username');
      let email = str(b.email).trim().toLowerCase();
      if (b.username !== undefined) {
        const name = str(b.username).trim().toLowerCase();
        if (!name) return fail(400, 'validation', 'Enter a username');
        const owner = db.current.users.find((u) => u.username === name);
        if (!owner?.email) return new HttpResponse(null, { status: 202 });
        email = owner.email;
      }
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail(400, 'validation', 'Enter a valid email address');
      const now = Date.now();
      const recent = (db.current.resetRequests.get(email) ?? []).filter((at) => now - at < RESET_WINDOW_MS);
      if (recent.length >= RESET_REQUESTS_PER_WINDOW) return fail(429, 'rate_limited', 'Too many reset requests; try again later');
      db.current.resetRequests.set(email, [...recent, now]);
      const user = db.current.users.find((u) => u.email === email);
      if (user) {
        const token = `reset_${nextId('t')}_${Math.random().toString(36).slice(2, 10)}`;
        db.current.resetTokens.set(token, { userId: user.id, expiresAt: now + RESET_TOKEN_MS });
        db.current.messages.push({ to: email, channel: 'email', text: `Reset your VisitorPro password: visitorpro://reset-password?token=${token} (expires in 30 minutes)`, at: new Date(now).toISOString() });
      }
      return new HttpResponse(null, { status: 202 });
    }),
  ),

  http.post(url('/auth/password/reset'), async ({ request }) =>
    withIdempotency(request, publicScope(request), async () => {
      const b = await readBody<S.ResetPasswordInput>(request);
      const entry = db.current.resetTokens.get(str(b.token));
      if (!entry || entry.expiresAt < Date.now()) return fail(400, 'invalid_reset_link', 'This reset link has expired or was already used');
      if (str(b.newPassword).length < 8) return fail(400, 'validation', 'The new password needs at least 8 characters');
      const user = db.current.users.find((u) => u.id === entry.userId)!;
      user.password = str(b.newPassword);
      user.failedLogins = 0;
      user.lockedUntil = null;
      // Single use; and every session of the account ends (a stolen phone stays signed out).
      for (const [token, r] of [...db.current.resetTokens]) if (r.userId === user.id) db.current.resetTokens.delete(token);
      for (const [token, userId] of [...db.current.refreshTokens]) if (userId === user.id) db.current.refreshTokens.delete(token);
      for (const [token, userId] of [...db.current.accessTokens]) if (userId === user.id) db.current.accessTokens.delete(token);
      return new HttpResponse(null, { status: 204 });
    }),
  ),

  http.get(url('/me'), ({ request }) => {
    const user = authenticate(request);
    return user instanceof Response ? user : json(publicUser(user));
  }),

  http.patch(url('/me'), async ({ request }) => {
    const user = authenticate(request);
    if (user instanceof Response) return user;
    return withIdempotency(request, user.id, async () => {
      const b = await readBody<S.UpdateMeInput>(request);
      if (b.name !== undefined) {
        if (str(b.name).length < 2) return fail(400, 'validation', 'Enter your full name');
        user.name = str(b.name);
      }
      if (b.phone !== undefined) user.phone = str(b.phone) || null;
      if (b.title !== undefined) user.title = str(b.title) || null;
      if (b.avatarPreset !== undefined) user.avatarPreset = b.avatarPreset;
      return json(publicUser(user));
    });
  }),

  http.get(url('/orgs/join'), ({ request }) => {
    const user = authenticate(request);
    if (user instanceof Response) return user;
    return json(db.current.joinRequests.filter((j) => j.userId === user.id).map(toJoinRequest).reverse());
  }),

  // ----- Organizations -----
  http.post(url('/orgs'), async ({ request }) => {
    const user = authenticate(request);
    if (user instanceof Response) return user;
    return withIdempotency(request, user.id, async () => {
      const b = await readBody<S.CreateOrgInput>(request);
      const name = str(b.name);
      if (!name || !str(b.siteName) || !b.type || !b.size) return fail(400, 'validation', 'Name, type, size and first site are required');
      if (db.current.orgs.some((o) => o.name.toLowerCase() === name.toLowerCase())) return fail(409, 'org_name_taken', 'An organization with this name already exists');
      const id = nextId('org');
      const org: S.Organization = {
        id,
        name,
        code: `${name.slice(0, 3).toUpperCase()}-${String(db.current.seq).slice(-4)}`,
        type: getPlaybook(b.type).type,
        size: b.size,
        photoPolicy: 'optional',
        retentionDays: 90,
        sites: [{ id: nextId('site'), orgId: id, name: str(b.siteName) }],
      };
      db.current.orgs.push(org);
      db.current.memberships.push({ userId: user.id, orgId: id, role: 'admin', siteId: null, active: true });
      db.current.settings[id] = { requireIdScan: true, requirePhoto: false, hostApproval: true, consent: true, overstayAlerts: true, watchlistScreening: true, retentionDays: 90, photoPolicy: 'optional', capacity: null, endOfDay: '20:00' };
      return json({ ...org, role: 'admin', siteId: null } satisfies S.MyOrganization, 201);
    });
  }),

  http.get(url('/orgs/mine'), ({ request }) => {
    const user = authenticate(request);
    if (user instanceof Response) return user;
    const mine: S.MyOrganization[] = db.current.memberships
      .filter((m) => m.userId === user.id && m.active)
      .flatMap((m) => {
        const org = db.current.orgs.find((o) => o.id === m.orgId);
        return org ? [{ ...org, role: m.role, siteId: m.siteId }] : [];
      });
    return json(mine);
  }),

  http.patch(
    url('/orgs/:id'),
    orgRoute({ action: 'org.manage' }, ({ org, params, body, user }) => {
      if (param(params, 'id') !== org.id) return fail(403, 'wrong_org', 'X-Org-Id does not match the organization');
      const patch = body as S.UpdateOrgInput;
      if (patch.name !== undefined) org.name = str(patch.name) || org.name;
      if (patch.type !== undefined) org.type = getPlaybook(patch.type).type;
      if (patch.size !== undefined) org.size = patch.size;
      if (patch.photoPolicy !== undefined) {
        org.photoPolicy = patch.photoPolicy;
        const s = db.current.settings[org.id];
        if (s) s.photoPolicy = patch.photoPolicy;
      }
      audit(org.id, user, 'org.update', 'admin', 'org', org.id, `${firstName(user.name)} updated the organization`);
      return json(org);
    }),
  ),

  // Milestone 7: a new join code; the old one stops working at once.
  http.post(
    url('/orgs/:id/code'),
    orgRoute({ action: 'org.manage' }, ({ org, params, user }) => {
      if (param(params, 'id') !== org.id) return fail(403, 'wrong_org', 'X-Org-Id does not match the organization');
      const prefix = org.code.split('-')[0] ?? 'ORG';
      let code = org.code;
      while (code === org.code || db.current.orgs.some((o) => o.code === code)) {
        db.current.seq += 1;
        code = `${prefix}-${1000 + ((db.current.seq * 7919) % 9000)}`;
      }
      org.code = code;
      audit(org.id, user, 'org.code', 'admin', 'org', org.id, `${firstName(user.name)} made a new join code`);
      return json({ code } satisfies S.JoinCodeResponse);
    }),
  ),

  http.post(url('/orgs/join'), async ({ request }) => {
    const user = authenticate(request);
    if (user instanceof Response) return user;
    return withIdempotency(request, user.id, async () => {
      const b = await readBody<S.JoinOrgInput>(request);
      const org = db.current.orgs.find((o) => o.code.toLowerCase() === str(b.code).toLowerCase());
      if (!org) return fail(404, 'invalid_code', 'That organization code is not valid');
      if (db.current.memberships.some((m) => m.orgId === org.id && m.userId === user.id)) return fail(409, 'conflict', 'You are already a member');
      const pending = db.current.joinRequests.find((j) => j.orgId === org.id && j.userId === user.id && j.status === 'pending');
      if (pending) return fail(409, 'conflict', 'Your request is waiting for an admin');
      const jr: S.JoinRequest = { id: nextId('jr'), orgId: org.id, orgName: org.name, userId: user.id, username: user.username, name: user.name, status: 'pending', createdAt: nowIso() };
      db.current.joinRequests.push(jr);
      return json(jr, 201);
    });
  }),

  // ----- Members -----
  http.get(url('/members'), orgRoute({ action: 'members.manage' }, ({ org, url: u }) =>
    json(paginate(db.current.memberships.filter((m) => m.orgId === org.id).map(toMember), u)),
  )),

  // Milestone 7: find an account by username before adding it (the canvas add-member sheet).
  http.get(url('/members/lookup'), orgRoute({ action: 'members.manage' }, ({ org, url: u }) => {
    const username = (u.searchParams.get('username') ?? '').trim().replace(/^@/, '').toLowerCase();
    const target = db.current.users.find((x) => x.username === username);
    if (!target) return fail(404, 'not_found', 'No account with that username');
    const member = db.current.memberships.some((m) => m.orgId === org.id && m.userId === target.id);
    return json({ username: target.username, name: target.name, member } satisfies S.MemberLookup);
  })),

  http.post(url('/members'), orgRoute({ action: 'members.manage' }, ({ org, body, user }) => {
    const b = body as Partial<S.AddMemberInput>;
    if (!isRole(b.role)) return fail(400, 'validation', 'Role must be admin, staff or guard');
    const target = db.current.users.find((u) => u.username === str(b.username).toLowerCase());
    if (!target) return fail(404, 'not_found', 'No account with that username');
    if (db.current.memberships.some((m) => m.orgId === org.id && m.userId === target.id)) return fail(409, 'conflict', 'Already a member');
    const m = { userId: target.id, orgId: org.id, role: b.role, siteId: b.siteId ?? null, active: true };
    db.current.memberships.push(m);
    audit(org.id, user, 'member.add', 'admin', 'user', target.id, `${firstName(user.name)} added ${target.name} to the team`);
    return json(toMember(m), 201);
  })),

  http.patch(url('/members/:id'), orgRoute({ action: 'members.manage' }, ({ org, params, body, user }) => {
    const m = db.current.memberships.find((x) => x.orgId === org.id && x.userId === param(params, 'id'));
    if (!m) return fail(404, 'not_found', 'Member not found');
    const b = body as S.UpdateMemberInput;
    if (b.role !== undefined && !isRole(b.role)) return fail(400, 'validation', 'Role must be admin, staff or guard');
    const losesAdmin = m.role === 'admin' && m.active && ((b.role && b.role !== 'admin') || b.active === false);
    if (losesAdmin && countAdmins(org.id) < 2) return fail(409, 'last_admin', 'Keep at least one admin');
    if (b.role) m.role = b.role;
    if (b.siteId !== undefined) m.siteId = b.siteId;
    if (b.active !== undefined) {
      m.active = b.active;
      // UC-04: disabling logs the person out of all devices.
      if (!b.active) revokeSessions(m.userId, 'member_disabled');
    }
    const target = toMember(m);
    audit(org.id, user, 'member.update', 'admin', 'user', m.userId, `${firstName(user.name)} changed access for ${target.name}`);
    return json(target);
  })),

  http.delete(url('/members/:id'), orgRoute({ action: 'members.manage' }, ({ org, params, user }) => {
    const idx = db.current.memberships.findIndex((x) => x.orgId === org.id && x.userId === param(params, 'id'));
    const m = db.current.memberships[idx];
    if (!m) return fail(404, 'not_found', 'Member not found');
    if (m.role === 'admin' && countAdmins(org.id) < 2) return fail(409, 'last_admin', 'Keep at least one admin');
    db.current.memberships.splice(idx, 1);
    audit(org.id, user, 'member.remove', 'admin', 'user', m.userId, `${firstName(user.name)} removed ${toMember(m).name || 'a member'}`);
    return new HttpResponse(null, { status: 204 });
  })),

  http.get(url('/join-requests'), orgRoute({ action: 'members.manage' }, ({ org, url: u }) =>
    json(paginate(db.current.joinRequests.filter((j) => j.orgId === org.id && j.status === 'pending'), u)),
  )),

  http.post(url('/join-requests/:id/decision'), orgRoute({ action: 'members.manage' }, ({ org, params, body, user }) => {
    const jr = db.current.joinRequests.find((j) => j.orgId === org.id && j.id === param(params, 'id'));
    if (!jr) return fail(404, 'not_found', 'Request not found');
    if (jr.status !== 'pending') return fail(409, 'conflict', 'Request already decided');
    const b = body as Partial<S.JoinDecisionInput>;
    if (b.decision !== 'approve' && b.decision !== 'decline') return fail(400, 'validation', 'Decision must be approve or decline');
    jr.status = b.decision === 'approve' ? 'approved' : 'declined';
    if (jr.status === 'approved') {
      db.current.memberships.push({ userId: jr.userId, orgId: org.id, role: isRole(b.role) ? b.role : 'staff', siteId: org.sites[0]?.id ?? null, active: true });
      audit(org.id, user, 'member.join', 'admin', 'user', jr.userId, `${jr.name} joined ${org.name}`);
    }
    return json(jr);
  })),

  // ----- Visitors and visits -----
  // Contract additions for Milestone 3: counts, summary and the registration pre-check come before /visits/:id.
  http.get(url('/visits/counts'), orgRoute({}, ({ org, url: u }) => {
    const q = (u.searchParams.get('q') ?? '').trim().toLowerCase();
    const inWindow = visitWindow(u);
    if (!inWindow) return fail(400, 'validation', 'from and to must be dates, with from before to');
    const rows = visitsFor(org.id).filter((v) => matchesSearch(v, q) && inWindow(v));
    const counts = Object.fromEntries(visitFilters.map((f) => [f, rows.filter((v) => matchesFilter(v, f)).length])) as S.VisitCounts;
    return json(counts);
  })),

  http.get(url('/visits/summary'), orgRoute({}, ({ org, role, user }) => {
    const rows = visitsFor(org.id);
    const finishedToday = rows.filter((v) => v.status === 'left' && v.inAt && v.outAt && isToday(v.outAt));
    const avg = finishedToday.length
      ? Math.round(finishedToday.reduce((sum, v) => sum + (Date.parse(v.outAt!) - Date.parse(v.inAt!)), 0) / finishedToday.length / 60_000)
      : null;
    const summary: S.VisitSummary = {
      onSite: rows.filter((v) => v.status === 'on_site' || v.status === 'overstay').length,
      expected: rows.filter((v) => v.status === 'expected').length,
      leftToday: rows.filter((v) => v.status === 'left' && v.outAt && isToday(v.outAt)).length,
      overstay: rows.filter((v) => v.status === 'overstay').length,
      capacity: db.current.settings[org.id]?.capacity ?? null,
      pendingRequests: db.current.requests.filter((r) => r.orgId === org.id && r.status === 'pending').length,
      staffOnDuty: db.current.memberships.filter((m) => m.orgId === org.id && m.active && m.role !== 'admin').length,
      activePasses: db.current.passes.filter((p) => p.orgId === org.id && p.status === 'active').length,
      openAlerts: alertsFor(org.id, role).filter((a) => !a.readBy[user.id]).length,
      avgVisitMinutes: avg,
      recent: rows.filter((v) => v.inAt && isToday(v.inAt)).sort((a, b) => Date.parse(b.inAt!) - Date.parse(a.inAt!)).slice(0, 5).map(publicVisit),
    };
    return json(summary);
  })),

  http.post(url('/visits/check'), orgRoute({ action: 'visitor.register' }, ({ org, body }) => {
    const b = body as Partial<S.RegistrationCheckInput>;
    const phone = normalizePhone(str(b.phone));
    const idHash = hashId(str(b.idNumber));
    // Same phone or same ID number (compared by hash), for someone inside now or registered today.
    const duplicates = visitsFor(org.id).filter((v) => {
      const current = v.status === 'on_site' || v.status === 'overstay' || (v.inAt && isToday(v.inAt)) || (v.expectedAt && isToday(v.expectedAt));
      const samePhone = phone && normalizePhone(v.visitor.phone) === phone;
      const sameId = idHash && v.idNumberFull && hashId(v.idNumberFull) === idHash;
      return current && (samePhone || sameId);
    });
    const settings = db.current.settings[org.id];
    const hit = settings?.watchlistScreening ? onWatchlist(org.id, str(b.name), str(b.idNumber) || null) : undefined;
    return json({ duplicates: duplicates.map(publicVisit), watchlist: hit ? { reason: hit.reason } : null } satisfies S.RegistrationCheck);
  })),

  http.get(url('/visits'), orgRoute({}, ({ org, url: u }) => {
    const status = (u.searchParams.get('status') ?? 'all') as S.VisitStatusFilter;
    const q = (u.searchParams.get('q') ?? '').trim().toLowerCase();
    const inWindow = visitWindow(u);
    if (!inWindow) return fail(400, 'validation', 'from and to must be dates, with from before to');
    const items = visitsFor(org.id)
      .filter((v) => matchesFilter(v, status) && matchesSearch(v, q) && inWindow(v))
      .map(publicVisit);
    return json(paginate(items, u));
  })),

  // W2: the visits table as CSV for the web console (admins), newest first, never ID numbers. Audited.
  http.get(url('/visits/export'), orgRoute({ action: 'reports.view' }, ({ org, url: u, user }) => {
    const status = (u.searchParams.get('status') ?? 'all') as S.VisitStatusFilter;
    const q = (u.searchParams.get('q') ?? '').trim().toLowerCase();
    const inWindow = visitWindow(u);
    if (!inWindow) return fail(400, 'validation', 'from and to must be dates, with from before to');
    const rows = visitsFor(org.id)
      .filter((v) => matchesFilter(v, status) && matchesSearch(v, q) && inWindow(v))
      .sort((a, b) => visitTime(b) - visitTime(a));
    const cell = (s: string | null | undefined) => {
      const v = s ?? '';
      return `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
    };
    const lines = rows.map((v) =>
      [v.visitor.name, v.visitor.company, v.visitor.phone, v.hostName, v.purpose, v.status, v.expectedAt, v.inAt, v.outAt, v.passNumber, siteName(org.id, v.siteId)].map(cell).join(','),
    );
    audit(org.id, user, 'visits.export', 'admin', 'visits', status, `${firstName(user.name)} exported ${rows.length} visits`);
    const csv = ['visitor,company,phone,host,purpose,status,expected_at,in_at,out_at,pass_number,site', ...lines].join('\n');
    return new HttpResponse(csv, { status: 200, headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
  })),

  http.get(url('/visits/:id'), orgRoute({}, ({ org, params }) => {
    const v = visitsFor(org.id).find((x) => x.id === param(params, 'id'));
    return v ? json(toDetail(v)) : fail(404, 'not_found', 'Visit not found');
  })),

  http.post(url('/visits/:id/reveal-id'), orgRoute({ action: 'id.view' }, ({ org, params, user, role }) => {
    const v = visitsFor(org.id).find((x) => x.id === param(params, 'id'));
    if (!v) return fail(404, 'not_found', 'Visit not found');
    if (!v.idNumberFull) return fail(404, 'not_found', 'No ID was recorded for this visit');
    // Staff: only visitors they host or registered (PRD section 2, "Limited (own visitors)").
    if (grantFor(role, 'id.view') === 'own' && v.hostId !== user.id && v.registeredById !== user.id) {
      return fail(403, 'forbidden', 'You can only see IDs of your own visitors');
    }
    audit(org.id, user, 'id.view', 'id_access', 'visit', v.id, `${firstName(user.name)} viewed the ID of ${v.visitor.name}`);
    return json({ idNumber: v.idNumberFull } satisfies S.RevealIdResponse);
  })),

  http.get(url('/hosts'), orgRoute({}, ({ org }) =>
    json(
      db.current.memberships
        .filter((m) => m.orgId === org.id && m.active && m.role !== 'guard')
        .map((m) => ({ id: m.userId, name: db.current.users.find((u) => u.id === m.userId)?.name ?? '' }) satisfies S.Host)
        .sort((a, b) => a.name.localeCompare(b.name)),
    ),
  )),

  http.post(url('/visits'), orgRoute({ action: 'visitor.register' }, ({ org, body, user, siteId, role }) => {
    const b = body as Partial<S.CreateVisitInput>;
    const settings = db.current.settings[org.id];
    const name = str(b.visitor?.name);
    const phone = str(b.visitor?.phone);
    if (!name || !phone || !str(b.purpose)) return fail(400, 'validation', 'Name, phone and purpose are required');
    const idNumber = str(b.visitor?.idNumber) || null;
    if (b.visitor?.idType === 'cnic' && idNumber && !isValidCnic(idNumber)) return fail(400, 'validation', 'CNIC must look like 12345-1234567-1');
    if (settings?.requireIdScan && (!idNumber || !str(b.idImageKey))) return fail(400, 'id_required', 'This organization requires an ID number and ID photo for every visitor');
    if (org.photoPolicy === 'required' && !str(b.photoKey)) return fail(400, 'photo_required', 'This organization requires a visitor photo');
    if (settings?.consent && b.consent !== true) return fail(400, 'consent_required', 'The visitor must accept the privacy and NDA screen');
    let override: { hitId: string; note: string } | null = null;
    if (settings?.watchlistScreening) {
      const hit = onWatchlist(org.id, name, idNumber);
      const note = str(b.watchlistOverrideNote);
      if (hit && !note) {
        alert(org.id, 'watchlist', { type: 'watchlist', id: hit.id }, `Watchlist match: ${name}`, hit.reason, 'watchlist.override');
        return fail(409, 'watchlist_match', `${name} matches the watchlist: ${hit.reason}`);
      }
      if (hit && !can(role, 'watchlist.override')) return fail(403, 'forbidden', 'Only security can let a watchlist match in');
      if (hit) override = { hitId: hit.id, note };
    }
    const host = db.current.users.find((u) => u.id === b.hostId);
    const localAt = localTime(b.at);
    const at = localAt ?? nowIso();
    const visit: DbVisit = {
      id: nextId('v'),
      orgId: org.id,
      visitor: { id: nextId('vr'), name, phone, company: str(b.visitor?.company), idType: b.visitor?.idType ?? null, idNumberMasked: idNumber ? maskIdNumber(idNumber) : null },
      idNumberFull: idNumber,
      photoKey: str(b.photoKey) || null,
      idImageKey: str(b.idImageKey) || null,
      registeredById: user.id,
      hostId: host?.id ?? null,
      hostName: host?.name ?? null,
      siteId: str(b.siteId) || siteId || org.sites[0]?.id || '',
      purpose: str(b.purpose),
      scenario: str(b.scenario) || null,
      scenarioDetails: scenarioDetailsOf(b.scenarioDetails),
      status: 'on_site',
      expectedAt: null,
      inAt: at,
      outAt: null,
      consentAt: b.consent ? at : null,
      consentVersion: b.consent ? str(b.consentVersion) || null : null,
      passNumber: null,
      inSyncedAt: localAt ? nowIso() : null,
    };
    db.current.visits.unshift(visit);
    const pass = publicPass(newPass(org.id, visit, at));
    if (override) {
      // The override and its note are logged (PRD section 9).
      audit(org.id, user, 'watchlist.override', 'admin', 'visit', visit.id, `${firstName(user.name)} let ${name} in despite a watchlist match: ${override.note}`);
    }
    audit(org.id, user, 'visit.checkin', 'passes', 'visit', visit.id, `${firstName(user.name)} registered ${name}`);
    return json({ visit: publicVisit(visit), pass } satisfies S.CreateVisitResponse, 201);
  })),

  http.post(url('/visits/:id/check-in'), orgRoute({ action: 'visit.checkInOut' }, ({ org, params, body, user }) => {
    const v = visitsFor(org.id).find((x) => x.id === param(params, 'id'));
    if (!v) return fail(404, 'not_found', 'Visit not found');
    const pass = db.current.passes.find((p) => p.visitId === v.id);
    // A pass revoked while the phone was offline: the queued check-in is rejected (PRD section 11).
    if (pass?.status === 'revoked') return fail(409, 'pass_revoked', `The gate pass of ${v.visitor.name} was revoked`);
    // Milestone 8: another phone got there first (a queued check-in synced late). Distinct codes let the
    // app treat it as done instead of failed.
    if (v.status === 'on_site' || v.status === 'overstay' || v.status === 'left') return fail(409, 'already_checked_in', `${v.visitor.name} was already checked in`);
    if (v.status !== 'expected') return fail(409, 'conflict', 'This visitor is not expected');
    // Offline-queued check-ins keep the local time and record the sync time (PRD section 11).
    const localAt = localTime((body as S.CheckInOutInput).at);
    v.status = 'on_site';
    v.inAt = localAt ?? nowIso();
    v.inSyncedAt = localAt ? nowIso() : null;
    v.inGate = gateOf(org, (body as S.CheckInOutInput).gate);
    if (pass) pass.status = 'used';
    audit(org.id, user, 'visit.checkin', 'passes', 'visit', v.id, `${firstName(user.name)} checked in ${v.visitor.name}`);
    return json(publicVisit(v));
  })),

  http.post(url('/visits/:id/check-out'), orgRoute({ action: 'visit.checkInOut' }, ({ org, params, body, user }) => {
    const v = visitsFor(org.id).find((x) => x.id === param(params, 'id'));
    if (!v) return fail(404, 'not_found', 'Visit not found');
    if (v.status === 'left') return fail(409, 'already_checked_out', `${v.visitor.name} was already checked out`);
    if (v.status !== 'on_site' && v.status !== 'overstay') return fail(409, 'conflict', 'This visitor is not on site');
    // UC-09: an equipment pass still out on site blocks check-out until it is resolved.
    const open = openEquipmentFor(v.id);
    if (open) return fail(409, 'equipment_open', `Equipment pass ${open.number} is still open`);
    const localAt = localTime((body as S.CheckInOutInput).at);
    v.status = 'left';
    v.outAt = localAt ?? nowIso();
    v.outSyncedAt = localAt ? nowIso() : null;
    v.outGate = gateOf(org, (body as S.CheckInOutInput).gate);
    for (const p of db.current.passes) if (p.visitId === v.id && p.status === 'active') p.status = 'used';
    audit(org.id, user, 'visit.checkout', 'passes', 'visit', v.id, `${firstName(user.name)} checked out ${v.visitor.name}`);
    return json(publicVisit(v));
  })),

  // ----- Pre-booking -----
  http.post(url('/invites'), orgRoute({ action: 'visitor.register' }, ({ org, body, user, siteId }) => {
    const b = body as Partial<S.CreateInviteInput>;
    const phone = str(b.phone).replace(/\s/g, '');
    const email = str(b.email);
    if (!str(b.name) || !str(b.purpose) || !b.expectedAt) return fail(400, 'validation', 'Name, purpose and time are required');
    if (!/^(\+92|0)3\d{9}$/.test(phone)) return fail(400, 'validation', 'Enter a mobile number like +92 300 1234567');
    if (b.channel !== 'whatsapp' && b.channel !== 'sms' && b.channel !== 'email') return fail(400, 'validation', 'Channel must be whatsapp, sms or email');
    if (b.channel === 'email' && !email) return fail(400, 'validation', 'An email address is needed to send by email');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(400, 'validation', 'Enter a valid email address');
    const expected = Date.parse(b.expectedAt);
    // A few minutes of slack for a slot picked just before it starts.
    if (!Number.isFinite(expected) || expected < Date.now() - 15 * 60_000) return fail(400, 'validation', 'Pick a time that has not passed');
    if (expected > Date.now() + 31 * 24 * 3_600_000) return fail(400, 'validation', 'Pick a day within the next month');
    // The host: one sent, or the caller when they can host (guards pick one).
    const hostIds = db.current.memberships.filter((m) => m.orgId === org.id && m.active && m.role !== 'guard').map((m) => m.userId);
    const hostId = b.hostId ?? (hostIds.includes(user.id) ? user.id : undefined);
    if (!hostId || !hostIds.includes(hostId)) return fail(400, 'validation', 'Pick who the visitor is meeting');
    const host = db.current.users.find((u) => u.id === hostId);
    const visit: DbVisit = {
      id: nextId('v'),
      orgId: org.id,
      visitor: { id: nextId('vr'), name: str(b.name), phone: str(b.phone), company: str(b.company), idType: null, idNumberMasked: null },
      idNumberFull: null,
      photoKey: null,
      idImageKey: null,
      registeredById: user.id,
      hostId: host?.id ?? null,
      hostName: host?.name ?? null,
      siteId: siteId ?? org.sites[0]?.id ?? '',
      purpose: str(b.purpose),
      scenario: null,
      status: 'expected',
      expectedAt: new Date(expected).toISOString(),
      inAt: null,
      outAt: null,
      consentAt: null,
      passNumber: null,
      email: email || null,
    };
    db.current.visits.unshift(visit);
    const dbPass = newPass(org.id, visit, visit.expectedAt!);
    // UC-06: a failed WhatsApp delivery falls back to SMS. Numbers ending 0000 simulate the failure.
    const deliveredVia: S.InviteChannel = b.channel === 'whatsapp' && phone.endsWith('0000') ? 'sms' : b.channel;
    dbPass.deliveredVia = deliveredVia;
    const pass = publicPass(dbPass);
    audit(org.id, user, 'pass.issue', 'passes', 'pass', pass.id, `${firstName(user.name)} issued pass ${pass.number} to ${visit.visitor.name}`);
    const share = shareFor(deliveredVia, phone, `Your visitor pass ${pass.number} for ${org.name}. Show the QR code at the gate, or give the code ${dbPass.oneTimeCode}.`);
    return json({ visit: publicVisit(visit), pass, deliveredVia, share } satisfies S.InviteResponse, 201);
  })),

  // ----- Passes -----
  http.get(url('/passes'), orgRoute({}, ({ org, url: u }) => {
    const raw = u.searchParams.get('status') ?? 'all';
    const filter = (PASS_FILTERS as readonly string[]).includes(raw) ? (raw as S.PassStatusFilter) : 'all';
    const q = (u.searchParams.get('q') ?? '').trim().toLowerCase();
    // Newest window first.
    const rows = db.current.passes
      .filter((p) => p.orgId === org.id && passMatches(p, filter, q))
      .sort((x, y) => Date.parse(y.validFrom) - Date.parse(x.validFrom));
    return json(paginate(rows.map(passItem), u));
  })),

  http.get(url('/passes/counts'), orgRoute({}, ({ org, url: u }) => {
    const q = (u.searchParams.get('q') ?? '').trim().toLowerCase();
    const mine = db.current.passes.filter((p) => p.orgId === org.id);
    return json(Object.fromEntries(PASS_FILTERS.map((f) => [f, mine.filter((p) => passMatches(p, f, q)).length])) as S.PassCounts);
  })),

  // What a gate phone needs to scan offline (PRD section 10): passes that can still be used.
  http.get(url('/passes/gate-list'), orgRoute({ action: 'visit.checkInOut' }, ({ org }) => {
    const passes = db.current.passes
      .filter((p) => p.orgId === org.id)
      .flatMap((p): S.GatePass[] => {
        const v = db.current.visits.find((x) => x.id === p.visitId);
        // A revoked pass drops off the list at the next sync (Milestone 7).
        if (!v || v.status === 'left' || v.status === 'declined' || p.status === 'revoked') return [];
        return [{
          id: p.id,
          visitId: p.visitId,
          number: p.number,
          tokenHash: sha256Hex(p.qrToken),
          siteId: p.siteId,
          validFrom: p.validFrom,
          validTo: p.validTo,
          status: effectiveStatus(p),
          visitStatus: v.status,
          visitorName: v.visitor.name,
          company: v.visitor.company || null,
          hostName: v.hostName,
          blocked: !!onWatchlist(org.id, v.visitor.name, v.idNumberFull),
        }];
      });
    return json({ generatedAt: nowIso(), passes } satisfies S.GateList);
  })),

  http.get(url('/passes/:id'), orgRoute({}, ({ org, params }) => {
    const p = db.current.passes.find((x) => x.id === param(params, 'id') && x.orgId === org.id);
    if (!p) return fail(404, 'not_found', 'Pass not found');
    return json(passDetail(org.id, p));
  })),

  // Milestone 7: revoke (admin, the staff member who issued it, a guard) with a reason, and resend.
  http.post(url('/passes/:id/revoke'), orgRoute({ action: 'pass.revoke' }, ({ org, params, body, user, role }) => {
    const p = db.current.passes.find((x) => x.id === param(params, 'id') && x.orgId === org.id);
    if (!p) return fail(404, 'not_found', 'Pass not found');
    const v = db.current.visits.find((x) => x.id === p.visitId);
    if (grantFor(role, 'pass.revoke') === 'own' && v?.registeredById !== user.id) return fail(403, 'forbidden', 'Staff can revoke only passes they issued');
    const reason = str((body as Partial<S.RevokePassInput>).reason).trim();
    if (reason.length < 3) return fail(400, 'validation', 'Write why the pass is revoked');
    if (effectiveStatus(p) !== 'active') return fail(409, 'conflict', 'Only an active pass can be revoked');
    p.status = 'revoked';
    p.revokedReason = reason;
    p.revokedBy = user.id;
    audit(org.id, user, 'pass.revoke', 'passes', 'pass', p.id, `${firstName(user.name)} revoked pass ${p.number} of ${v?.visitor.name ?? 'a visitor'}: ${reason}`);
    return json(passDetail(org.id, p));
  })),

  http.post(url('/passes/:id/resend'), orgRoute({ action: 'visitor.register' }, ({ org, params, body, user }) => {
    const p = db.current.passes.find((x) => x.id === param(params, 'id') && x.orgId === org.id);
    if (!p) return fail(404, 'not_found', 'Pass not found');
    const v = db.current.visits.find((x) => x.id === p.visitId);
    const channel = (body as Partial<S.ResendPassInput>).channel;
    if (channel !== 'whatsapp' && channel !== 'sms' && channel !== 'email') return fail(400, 'validation', 'Channel must be whatsapp, sms or email');
    if (!v || effectiveStatus(p) !== 'active' || !sendable(v)) return fail(409, 'conflict', 'Only a pass that is still in use can be sent');
    if (!resendChannels(v).includes(channel)) return fail(400, 'validation', 'There is no email address for this visitor');
    const phone = v.visitor.phone.replace(/\s/g, '');
    // UC-06: a failed WhatsApp delivery falls back to SMS (numbers ending 0000 simulate it).
    const deliveredVia: S.InviteChannel = channel === 'whatsapp' && phone.endsWith('0000') ? 'sms' : channel;
    p.deliveredVia = deliveredVia;
    db.current.messages.push({ to: deliveredVia === 'email' ? v.email! : v.visitor.phone, channel: deliveredVia, text: `Your pass ${p.number} for ${org.name}, code ${p.oneTimeCode}.`, at: nowIso() });
    audit(org.id, user, 'pass.resend', 'passes', 'pass', p.id, `${firstName(user.name)} resent pass ${p.number} to ${v.visitor.name} by ${CHANNEL_NAME[deliveredVia]}`);
    const share = shareFor(deliveredVia, v.visitor.phone, `Your visitor pass ${p.number} for ${org.name}. Show the QR code at the gate, or give the code ${p.oneTimeCode}.`);
    return json({ pass: passDetail(org.id, p), deliveredVia, share } satisfies S.ResendPassResponse);
  })),

  http.post(url('/passes/scan'), orgRoute({ action: 'visit.checkInOut' }, (ctx) => {
    const b = ctx.body as Partial<S.ScanInput>;
    const pass = db.current.passes.find((p) => p.qrToken === str(b.token));
    return json(alertBlockedScan(ctx, scanOutcome(ctx, pass, b.siteId ? str(b.siteId) : null)));
  })),

  http.post(url('/passes/lookup-code'), orgRoute({ action: 'visit.checkInOut' }, (ctx) => {
    const b = ctx.body as Partial<S.LookupCodeInput>;
    const code = str(b.code).trim().toUpperCase();
    const siteId = b.siteId ? str(b.siteId) : null;
    const byNumber = db.current.passes.find((p) => p.number === code && p.orgId === ctx.org.id);
    if (byNumber) return json(alertBlockedScan(ctx, scanOutcome(ctx, byNumber, siteId)));
    const byCode = db.current.passes.find((p) => p.oneTimeCode === code && p.orgId === ctx.org.id);
    if (!byCode) return json(scanOutcome(ctx, undefined, siteId));
    // One-time codes are single use: the check-in uses the pass, and from then on the pass number
    // is the way to look the visitor up (to check out, for example).
    const outcome = alertBlockedScan(ctx, scanOutcome(ctx, byCode, siteId));
    if (byCode.status !== 'active' && outcome.result !== 'blocked') return json({ ...outcome, result: 'used', action: null } satisfies S.ScanResult);
    return json(outcome);
  })),

  // ----- Requests -----
  http.get(url('/requests'), orgRoute({ action: 'request.decide' }, ({ org, url: u }) =>
    json(paginate(db.current.requests.filter((r) => r.orgId === org.id && r.status === 'pending').sort((x, y) => Date.parse(x.expectedAt) - Date.parse(y.expectedAt)).map(publicRequest), u)),
  )),

  http.post(url('/requests/:id/decision'), orgRoute({ action: 'request.decide' }, ({ org, params, body, user }) => {
    const r = db.current.requests.find((x) => x.orgId === org.id && x.id === param(params, 'id'));
    if (!r) return fail(404, 'not_found', 'Request not found');
    if (r.status !== 'pending') return fail(409, 'conflict', 'This request was already decided');
    const b = body as Partial<S.RequestDecisionInput>;
    if (b.decision !== 'approve' && b.decision !== 'decline') return fail(400, 'validation', 'Decision must be approve or decline');
    const reason = str(b.reason);
    if (b.decision === 'decline' && !reason) return fail(400, 'validation', 'Give a reason for declining');
    r.status = b.decision === 'approve' ? 'approved' : 'declined';
    r.decidedBy = user.id;
    r.decidedAt = nowIso();
    r.reason = reason || null;
    const gate = membersWho(org.id, 'visit.checkInOut');
    if (r.status === 'approved') {
      // UC-08: the approval books the visit, issues the pass and tells the visitor and the gate.
      const host = db.current.users.find((x) => x.id === r.hostId);
      const visit: DbVisit = {
        id: nextId('v'),
        orgId: org.id,
        visitor: { id: nextId('vr'), name: r.visitorName, phone: r.phone, company: r.company, idType: null, idNumberMasked: null },
        idNumberFull: null,
        photoKey: null,
        idImageKey: null,
        registeredById: user.id,
        hostId: host?.id ?? null,
        hostName: host?.name ?? r.hostName,
        siteId: r.siteId,
        purpose: r.purpose,
        scenario: null,
        status: 'expected',
        expectedAt: r.expectedAt,
        inAt: null,
        outAt: null,
        consentAt: null,
        passNumber: null,
      };
      db.current.visits.unshift(visit);
      const pass = newPass(org.id, visit, r.expectedAt);
      pass.deliveredVia = 'whatsapp';
      r.visitId = visit.id;
      r.passNumber = pass.number;
      db.current.messages.push({ to: r.phone, channel: 'whatsapp', text: `Your visit to ${org.name} is approved. Pass ${pass.number}, code ${pass.oneTimeCode}.`, at: nowIso() });
      pushTo(gate, `Request approved: ${r.visitorName}`, `Expected ${new Date(r.expectedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}, pass ${pass.number}`, { url: `/visit/${visit.id}`, orgId: org.id, type: 'request_decided' });
      audit(org.id, user, 'request.approve', 'passes', 'request', r.id, `${firstName(user.name)} approved the visit of ${r.visitorName}`);
    } else {
      db.current.messages.push({ to: r.phone, channel: 'whatsapp', text: `Your visit request to ${org.name} was declined: ${reason}`, at: nowIso() });
      pushTo(gate, `Request declined: ${r.visitorName}`, reason, { url: '/alerts', orgId: org.id, type: 'request_decided' });
      audit(org.id, user, 'request.decline', 'passes', 'request', r.id, `${firstName(user.name)} declined the visit of ${r.visitorName}`);
    }
    return json(publicRequest(r));
  })),

  // ----- Equipment -----
  http.get(url('/equipment'), orgRoute({}, ({ org, url: u }) => {
    const tab = u.searchParams.get('tab') as S.EquipmentTab | null;
    const direction = u.searchParams.get('direction');
    const rows = equipmentMatching(org.id, u.searchParams.get('q'))
      .filter((e) => !tab || e.status === EQ_TAB_STATUS[tab])
      .filter((e) => direction !== 'in' && direction !== 'out' ? true : e.direction === direction)
      .sort((x, y) => Date.parse(y.createdAt) - Date.parse(x.createdAt));
    return json(paginate(rows.map(publicEquipment), u));
  })),

  http.get(url('/equipment/counts'), orgRoute({}, ({ org, url: u }) => {
    const rows = equipmentMatching(org.id, u.searchParams.get('q'));
    const count = (t: S.EquipmentTab) => rows.filter((e) => e.status === EQ_TAB_STATUS[t]).length;
    return json({ out: count('out'), verified: count('verified'), issues: count('issues') } satisfies S.EquipmentCounts);
  })),

  http.get(url('/equipment/:id'), orgRoute({}, ({ org, params }) => {
    const e = equipmentOf(org.id, param(params, 'id'));
    return e ? json(publicEquipment(e)) : fail(404, 'not_found', 'Equipment pass not found');
  })),

  http.post(url('/equipment'), orgRoute({ action: 'equipment.create' }, ({ org, body, user }) => {
    const b = body as Partial<S.CreateEquipmentInput>;
    const cnic = str(b.driverCnic);
    if (str(b.driverName).length < 2) return fail(400, 'validation', 'Enter the driver name');
    if (!isValidCnic(cnic)) return fail(400, 'validation', 'CNIC must look like 12345-1234567-1');
    if (!isValidMobile(str(b.phone))) return fail(400, 'validation', 'Enter the driver phone number');
    if (!isValidPlate(str(b.plate))) return fail(400, 'validation', 'Enter the vehicle number, for example LEA-5521');
    if (!str(b.vehicleType) || !str(b.purpose)) return fail(400, 'validation', 'Vehicle type and purpose are required');
    const people = Number(b.people);
    if (!Number.isInteger(people) || people < 1 || people > EQ_MAX_PEOPLE) return fail(400, 'validation', `People in the vehicle: 1 to ${EQ_MAX_PEOPLE}`);
    if (b.direction !== 'in' && b.direction !== 'out') return fail(400, 'validation', 'Pick Bringing in or Taking out');
    const items = b.items ?? [];
    if (items.length === 0) return fail(400, 'validation', 'Add at least one item with a quantity');
    if (items.some((i) => !str(i.name) || !Number.isInteger(i.qty) || i.qty < 1 || i.qty > EQ_MAX_QTY)) return fail(400, 'validation', `Each item needs a name and a quantity from 1 to ${EQ_MAX_QTY}`);
    const photos = (b.entryPhotoKeys ?? []).filter((k) => str(k));
    if (org.photoPolicy === 'required' && photos.length < 2) return fail(400, 'equipment_photo_required', 'Photos of the vehicle and the load are required');
    let linked: DbVisit | undefined;
    if (str(b.visitId)) {
      linked = db.current.visits.find((v) => v.orgId === org.id && v.id === str(b.visitId));
      if (!linked) return fail(404, 'not_found', 'Visit not found');
      if (linked.status === 'left' || linked.status === 'declined') return fail(409, 'conflict', 'This visit is over');
    }
    const at = localTime(b.at);
    const numbers = db.current.equipment.map((e) => Number(e.number.replace(/\D/g, '')) || 0);
    const pass: DbEquipment = {
      id: nextId('eq'),
      orgId: org.id,
      visitId: linked?.id ?? null,
      visitName: linked?.visitor.name ?? null,
      number: `EQ-${Math.max(1000, ...numbers) + 1}`,
      qrToken: '',
      driverName: str(b.driverName),
      driverIdMasked: maskIdNumber(cnic),
      driverIdCipher: encryptId(org.id, cnic),
      driverIdHash: hashDriverId(org.id, cnic),
      phone: str(b.phone),
      plate: normalizePlate(str(b.plate)),
      vehicleType: str(b.vehicleType),
      people,
      helper: str(b.helper) || null,
      purpose: str(b.purpose),
      scenario: str(b.scenario) || null,
      direction: b.direction,
      status: 'out_on_site',
      items: items.map((i) => ({ id: nextId('it'), name: str(i.name), qtyExpected: i.qty, qtyReturned: null })),
      entryPhotoKeys: org.photoPolicy === 'off' ? [] : photos,
      returnPhotoKey: null,
      note: null,
      createdAt: at ?? nowIso(),
      createdById: user.id,
      createdByName: user.name,
      closedAt: null,
      returns: [],
      endOfDayFlaggedAt: null,
      syncedAt: at ? nowIso() : null,
      mismatchAlertedAt: null,
    };
    pass.qrToken = `qr.${pass.id}.signed`;
    db.current.equipment.unshift(pass);
    audit(org.id, user, 'equipment.issue', 'passes', 'equipment', pass.id, `${firstName(user.name)} issued equipment pass ${pass.number} for ${pass.plate}`);
    return json(publicEquipment(pass), 201);
  })),

  http.post(url('/equipment/:id/return-check'), orgRoute({ action: 'equipment.verify' }, ({ org, params, body, user }) => {
    const e = equipmentOf(org.id, param(params, 'id'));
    if (!e) return fail(404, 'not_found', 'Equipment pass not found');
    if (e.status !== 'out_on_site') return fail(409, 'conflict', 'This pass is already closed');
    const b = body as Partial<S.ReturnCheckInput>;
    const counts = new Map((b.items ?? []).map((i) => [i.itemId, Number(i.qtyReturned)]));
    const remaining = (i: S.EquipmentItem) => i.qtyExpected - (i.qtyReturned ?? 0);
    for (const i of e.items) {
      const n = counts.get(i.id) ?? (remaining(i) === 0 ? 0 : NaN);
      if (!Number.isInteger(n) || n < 0) return fail(400, 'validation', 'Count every item');
      counts.set(i.id, n);
    }
    const checks = b.vehicleChecks;
    if (!Array.isArray(checks) || checks.length !== 3 || checks.some((c) => typeof c !== 'boolean')) return fail(400, 'validation', 'Answer the three vehicle checks');
    const note = str(b.note) || null;
    const left = e.items.map((i) => remaining(i) - (counts.get(i.id) ?? 0));
    // A partial return: nothing extra, every vehicle check passed, and something still out.
    const partial = b.partial === true && left.every((n) => n >= 0) && left.some((n) => n > 0);
    if (b.partial === true && !partial) {
      if (left.some((n) => n < 0)) return fail(400, 'validation', 'More came back than is still out: close the pass instead');
      if (left.every((n) => n === 0)) return fail(400, 'validation', 'Everything is back: close the pass instead');
    }
    if (partial && checks.some((c) => !c)) return fail(400, 'validation', 'A failed vehicle check closes the pass as an issue');
    if (!partial && org.photoPolicy === 'required' && !str(b.returnPhotoKey)) return fail(400, 'equipment_photo_required', 'A return photo is required');
    const mismatch = !partial && (left.some((n) => n !== 0) || checks.some((c) => !c));
    if (mismatch && !note) return fail(400, 'note_required', 'Add a note explaining the difference');
    const at = localTime(b.at);
    for (const i of e.items) i.qtyReturned = (i.qtyReturned ?? 0) + (counts.get(i.id) ?? 0);
    const photoKey = org.photoPolicy === 'off' ? null : str(b.returnPhotoKey) || null;
    e.returns.push({
      at: at ?? nowIso(),
      byName: user.name,
      driverName: str(b.driverName) && str(b.driverName) !== e.driverName ? str(b.driverName) : null,
      counts: e.items.map((i) => ({ itemId: i.id, qty: counts.get(i.id) ?? 0 })),
      vehicleChecks: [checks[0]!, checks[1]!, checks[2]!],
      photoKey,
      note,
      partial,
      syncedAt: at ? nowIso() : null,
    });
    if (partial) {
      audit(org.id, user, 'equipment.partial_return', 'passes', 'equipment', e.id, `${firstName(user.name)} recorded a partial return on ${e.number}`);
      return json(publicEquipment(e));
    }
    e.returnPhotoKey = photoKey;
    e.note = note;
    e.status = mismatch ? 'issue' : 'verified';
    e.closedAt = at ?? nowIso();
    // UC-24: admins are alerted, once per pass (a re-opened pass closed again does not alert twice).
    if (mismatch && !e.mismatchAlertedAt) {
      e.mismatchAlertedAt = nowIso();
      alert(org.id, 'mismatch', { type: 'equipment', id: e.id }, `Equipment mismatch on ${e.number}`, note ?? '', 'equipment.reopen');
    }
    audit(org.id, user, 'equipment.return', 'passes', 'equipment', e.id, `${firstName(user.name)} closed ${e.number} as ${mismatch ? 'Issue' : 'Verified'}`);
    return json(publicEquipment(e));
  })),

  http.post(url('/equipment/:id/reopen'), orgRoute({ action: 'equipment.reopen' }, ({ org, params, body, user }) => {
    const e = equipmentOf(org.id, param(params, 'id'));
    if (!e) return fail(404, 'not_found', 'Equipment pass not found');
    if (e.status === 'out_on_site') return fail(409, 'conflict', 'This pass is already open');
    const reason = str((body as Partial<S.ReopenEquipmentInput>).reason);
    if (reason.length < 3) return fail(400, 'note_required', 'Say why the pass is re-opened');
    e.status = 'out_on_site';
    e.closedAt = null;
    // The next return check counts what is still out; the history stays.
    audit(org.id, user, 'equipment.reopen', 'passes', 'equipment', e.id, `${firstName(user.name)} re-opened ${e.number}: ${reason}`);
    return json(publicEquipment(e));
  })),

  http.post(url('/equipment/:id/reveal-id'), orgRoute({ action: 'id.view' }, ({ org, params, user, role }) => {
    const e = equipmentOf(org.id, param(params, 'id'));
    if (!e) return fail(404, 'not_found', 'Equipment pass not found');
    const visit = e.visitId ? db.current.visits.find((v) => v.id === e.visitId) : undefined;
    if (grantFor(role, 'id.view') === 'own' && e.createdById !== user.id && visit?.hostId !== user.id && visit?.registeredById !== user.id) {
      return fail(403, 'forbidden', 'You can only see IDs on passes you issued');
    }
    audit(org.id, user, 'id.view', 'id_access', 'equipment', e.id, `${firstName(user.name)} viewed the driver ID on ${e.number}`);
    return json({ idNumber: decryptId(org.id, e.driverIdCipher) } satisfies S.RevealIdResponse);
  })),

  // ----- Watchlist -----
  http.get(url('/watchlist'), orgRoute({ action: 'watchlist.edit' }, ({ org, url: u }) =>
    json(paginate(db.current.watchlist.filter((w) => w.orgId === org.id).map(publicWatch), u)),
  )),

  http.post(url('/watchlist'), orgRoute({ action: 'watchlist.edit' }, ({ org, body, user }) => {
    const b = body as Partial<S.AddWatchlistInput>;
    const name = str(b.name) || null;
    const idNumber = str(b.idNumber) || null;
    const reasonCode = b.reason;
    const note = str(b.note) || null;
    if (!name && !idNumber) return fail(400, 'validation', 'Add a name or an ID number');
    if (name && name.length < 2) return fail(400, 'validation', 'Enter the full name');
    if (idNumber && !isValidCnic(idNumber) && idNumber.length < 5) return fail(400, 'validation', 'Enter the ID number as shown on the card');
    if (!reasonCode || !(reasonCode in WATCH_REASONS)) return fail(400, 'validation', 'Pick a reason');
    if (reasonCode === 'other' && !note) return fail(400, 'note_required', 'Say why this person is on the watchlist');
    const entry = {
      id: nextId('w'),
      orgId: org.id,
      name,
      idNumberFull: idNumber,
      idNumberMasked: idNumber ? maskIdNumber(idNumber) : null,
      reasonCode,
      note,
      reason: reasonCode === 'other' ? (note ?? '') : WATCH_REASONS[reasonCode],
      createdBy: user.id,
      createdAt: nowIso(),
    };
    db.current.watchlist.unshift(entry);
    // The summary names the person or the masked number: never the full ID (PRD section 9).
    audit(org.id, user, 'watchlist.add', 'admin', 'watchlist', entry.id, `${firstName(user.name)} added ${name ?? entry.idNumberMasked} to the watchlist: ${entry.reason}`);
    return json(publicWatch(entry), 201);
  })),

  http.delete(url('/watchlist/:id'), orgRoute({ action: 'watchlist.edit' }, ({ org, params, user }) => {
    const idx = db.current.watchlist.findIndex((w) => w.orgId === org.id && w.id === param(params, 'id'));
    if (idx < 0) return fail(404, 'not_found', 'Entry not found');
    const [removed] = db.current.watchlist.splice(idx, 1);
    // Removed entries stay in the audit log (UC-11).
    audit(org.id, user, 'watchlist.remove', 'admin', 'watchlist', removed?.id ?? '', `${firstName(user.name)} removed ${removed?.name ?? removed?.idNumberMasked} from the watchlist`);
    return new HttpResponse(null, { status: 204 });
  })),

  // ----- Alerts -----
  http.get(url('/alerts'), orgRoute({}, ({ org, role, user, url: u }) => {
    const unread = u.searchParams.get('unread') === 'true';
    // Newest first.
    const rows = alertsFor(org.id, role)
      .filter((a) => !unread || !a.readBy[user.id])
      .sort((x, y) => Date.parse(y.at) - Date.parse(x.at));
    return json(paginate(rows.map((a) => publicAlert(a, user.id)), u));
  })),

  http.get(url('/alerts/count'), orgRoute({}, ({ org, role, user }) =>
    json({ unread: alertsFor(org.id, role).filter((a) => !a.readBy[user.id]).length } satisfies S.AlertCount),
  )),

  http.post(url('/alerts/read-all'), orgRoute({}, ({ org, role, user }) => {
    const at = nowIso();
    for (const a of alertsFor(org.id, role)) a.readBy[user.id] ??= at;
    return json({ unread: 0 } satisfies S.AlertCount);
  })),

  http.post(url('/alerts/:id/read'), orgRoute({}, ({ org, role, params, user }) => {
    const a = alertsFor(org.id, role).find((x) => x.id === param(params, 'id'));
    if (!a) return fail(404, 'not_found', 'Alert not found');
    a.readBy[user.id] ??= nowIso();
    return json(publicAlert(a, user.id));
  })),

  // ----- Devices (push) -----
  http.post(url('/devices'), async ({ request }) => {
    const user = authenticate(request);
    if (user instanceof Response) return user;
    const b = await readBody<S.RegisterDeviceInput>(request);
    const token = str(b.token);
    if (!token || (b.platform !== 'ios' && b.platform !== 'android' && b.platform !== 'web')) return fail(400, 'validation', 'Send the push token and platform');
    // A token belongs to one member: the phone changed hands or the member signed in again.
    db.current.devices = db.current.devices.filter((d) => d.token !== token);
    db.current.devices.push({ userId: user.id, token, platform: b.platform });
    return new HttpResponse(null, { status: 204 });
  }),

  http.delete(url('/devices/:token'), ({ request, params }) => {
    const user = authenticate(request);
    if (user instanceof Response) return user;
    db.current.devices = db.current.devices.filter((d) => !(d.token === param(params, 'token') && d.userId === user.id));
    return new HttpResponse(null, { status: 204 });
  }),

  // ----- Emergency -----
  http.get(url('/emergency'), orgRoute({}, ({ org }) => {
    const rc = rollCall(org.id);
    const accounted = rc ? rc.entries.filter((e) => e.safe).length : 0;
    return json({ active: !!rc, eventId: rc?.eventId ?? null, startedAt: rc?.startedAt ?? null, startedByName: rc?.startedByName ?? null, accounted, total: rc?.entries.length ?? 0 } satisfies S.EmergencyStatus);
  })),

  http.post(url('/emergency/start'), orgRoute({ action: 'emergency.start' }, ({ org, user }) => {
    let ev = db.current.emergencies.find((e) => e.orgId === org.id && !e.endedAt);
    if (!ev) {
      ev = { id: nextId('em'), orgId: org.id, startedAt: nowIso(), startedByName: user.name, endedAt: null, endedByName: null, safe: {} };
      db.current.emergencies.push(ev);
      alert(org.id, 'emergency', { type: 'emergency', id: ev.id }, 'Emergency mode started', `Started by ${user.name}. Account for everyone on site.`);
      audit(org.id, user, 'emergency.start', 'admin', 'emergency', ev.id, `${firstName(user.name)} started emergency roll call`);
    }
    return json(rollCall(org.id));
  })),

  http.get(url('/emergency/roll-call'), orgRoute({}, ({ org }) => {
    const rc = rollCall(org.id);
    return rc ? json(rc) : fail(404, 'not_found', 'No emergency in progress');
  })),

  http.post(url('/emergency/mark-safe'), orgRoute({ action: 'emergency.mark' }, ({ org, body, user }) => {
    const b = body as Partial<S.MarkSafeInput>;
    const ev = db.current.emergencies.find((e) => e.orgId === org.id && (b.eventId ? e.id === b.eventId : !e.endedAt));
    if (!ev) return fail(404, 'not_found', 'No emergency in progress');
    // A mark queued offline that arrives after the end is not applied (the summary is final).
    if (ev.endedAt) return fail(409, 'emergency_ended', 'This emergency has ended');
    const visitId = str(b.visitId);
    if (!rollCall(org.id)?.entries.some((e) => e.visitId === visitId)) return fail(404, 'not_found', 'This person is not on the roll call');
    const at = localTime(b.at) ?? nowIso();
    // The latest mark by time wins, so an older offline mark arriving late does not undo a newer one.
    const prev = ev.safe[visitId];
    if (!prev || Date.parse(prev.at) <= Date.parse(at)) ev.safe[visitId] = { safe: b.safe !== false, byName: user.name, at };
    return json(rollCall(org.id));
  })),

  http.post(url('/emergency/alert-security'), orgRoute({ action: 'emergency.mark' }, ({ org, user }) => {
    const rc = rollCall(org.id);
    if (!rc) return fail(404, 'not_found', 'No emergency in progress');
    const missing = rc.entries.filter((e) => !e.safe).length;
    alert(org.id, 'emergency', { type: 'emergency', id: rc.eventId }, 'Security alerted', `${user.name} asked security for help. ${missing} not yet accounted for.`, 'emergency.start');
    audit(org.id, user, 'emergency.alert_security', 'admin', 'emergency', rc.eventId, `${firstName(user.name)} alerted security during the roll call`);
    return json({ unread: missing } satisfies S.AlertCount);
  })),

  http.post(url('/emergency/end'), orgRoute({ action: 'emergency.end' }, ({ org, user }) => {
    const ev = db.current.emergencies.find((e) => e.orgId === org.id && !e.endedAt);
    if (!ev) return fail(404, 'not_found', 'No emergency in progress');
    const rc = rollCall(org.id)!;
    ev.endedAt = nowIso();
    ev.endedByName = user.name;
    const notAccounted = rc.entries.filter((e) => !e.safe);
    const summary: S.EmergencySummary = {
      ...rc,
      endedAt: ev.endedAt,
      endedByName: user.name,
      durationMinutes: Math.max(0, Math.round((Date.parse(ev.endedAt) - Date.parse(ev.startedAt)) / 60_000)),
      accounted: rc.entries.length - notAccounted.length,
      total: rc.entries.length,
      notAccounted,
    };
    pushTo(membersWho(org.id, null), 'Emergency ended', `${summary.accounted} of ${summary.total} accounted for`, { url: '/home', orgId: org.id, type: 'emergency_ended' });
    audit(org.id, user, 'emergency.end', 'admin', 'emergency', ev.id, `${firstName(user.name)} ended emergency roll call: ${summary.accounted} of ${summary.total} accounted for`);
    return json(summary);
  })),

  // ----- Reports -----
  http.get(url('/reports'), orgRoute({ action: 'reports.view' }, ({ org, url: u }) => {
    const raw = u.searchParams.get('range');
    const range: S.ReportRange = raw === 'weekly' || raw === 'monthly' ? raw : 'daily';
    return json(buildReport(org.id, range, new Date()));
  })),

  http.get(url('/reports/export'), orgRoute({ action: 'reports.view' }, ({ url: u }) =>
    json({ url: `${MOCK_API_BASE}/files/reports%2F${u.searchParams.get('range') ?? 'daily'}.pdf?sig=mock`, expiresIn: 60 } satisfies S.ExportResponse),
  )),

  // W5: the organization's playbook (its type's defaults, or its own edit of them).
  http.get(url('/playbook'), orgRoute({}, ({ org }) => json(orgPlaybook(org)))),

  http.put(url('/playbook'), orgRoute({ action: 'org.manage' }, ({ org, body, user }) => {
    const edit = checkPlaybook(body);
    if (typeof edit === 'string') return fail(400, 'validation', edit);
    db.current.playbooks[org.id] = { baseType: org.type, edit, updatedAt: nowIso(), updatedByName: user.name };
    audit(org.id, user, 'playbook.update', 'admin', 'org', org.id, `${firstName(user.name)} updated the playbook: ${edit.scenarios.length} scenarios, ${edit.purposes.length} visit purposes`);
    return json(orgPlaybook(org));
  })),

  http.delete(url('/playbook'), orgRoute({ action: 'org.manage' }, ({ org, user }) => {
    if (db.current.playbooks[org.id]) {
      delete db.current.playbooks[org.id];
      audit(org.id, user, 'playbook.reset', 'admin', 'org', org.id, `${firstName(user.name)} reset the playbook to the defaults`);
    }
    return json(orgPlaybook(org));
  })),

  // W4: scheduled report emails. The mock sends nothing; it keeps the schedule and its next time.
  http.get(url('/reports/schedules'), orgRoute({ action: 'reports.view' }, ({ org }) => json(schedulesOf(org.id)))),

  http.put(url('/reports/schedules/:range'), orgRoute({ action: 'reports.view' }, ({ org, params, body, user }) => {
    const range = param(params, 'range') as S.ReportRange;
    if (!REPORT_RANGES.includes(range)) return fail(404, 'not_found', 'No such report range');
    const b = body as Partial<S.UpdateReportScheduleInput>;
    if (typeof b.enabled !== 'boolean' || !Array.isArray(b.recipients)) return fail(400, 'validation', 'Say whether the schedule is on and who gets it');
    const ids = [...new Set(b.recipients.map(String))];
    if (ids.length > 10) return fail(400, 'validation', 'At most 10 recipients');
    if (b.enabled && ids.length === 0) return fail(400, 'validation', 'Choose at least one person to send the report to');
    const admins = new Set(db.current.memberships.filter((m) => m.orgId === org.id && m.active && m.role === 'admin').map((m) => m.userId));
    if (ids.some((x) => !admins.has(x))) return fail(400, 'validation', 'Reports can only go to active admins of this organization');
    const list = schedulesOf(org.id);
    const current = list.find((x) => x.range === range)!;
    const next: S.ReportSchedule = {
      ...current,
      enabled: b.enabled,
      recipients: ids,
      nextRunAt: b.enabled ? (current.nextRunAt ?? nextReportRun(range, new Date()).toISOString()) : null,
    };
    db.current.reportSchedules[org.id] = list.map((x) => (x.range === range ? next : x));
    const who = firstName(user.name);
    audit(org.id, user, 'report.schedule', 'admin', 'report', range,
      b.enabled ? `${who} set the ${range} report email to ${ids.length} ${ids.length === 1 ? 'person' : 'people'}` : `${who} turned off the ${range} report email`);
    return json(next);
  })),

  // ----- Audit -----
  http.get(url('/audit'), orgRoute({ action: 'audit.read' }, ({ org, url: u }) => {
    const rows = auditRows(org.id, u);
    if (rows instanceof Response) return rows;
    return json(paginate(rows.map(({ orgId: _o, ...a }) => a), u));
  })),

  http.get(url('/audit/export'), orgRoute({ action: 'audit.read' }, ({ org, url: u }) => {
    const rows = auditRows(org.id, u);
    if (rows instanceof Response) return rows;
    const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const csv = ['at,actor,action,type,target_type,target_id,summary', ...rows.map((a) => [a.at, a.actorName, a.action, a.type, a.targetType, a.targetId, a.summary].map(esc).join(','))].join('\n');
    return new HttpResponse(csv, { status: 200, headers: { 'Content-Type': 'text/csv' } });
  })),

  // ----- Files -----
  http.post(url('/uploads/sign'), orgRoute({}, ({ body }) => {
    const b = body as Partial<S.SignUploadInput>;
    const purposes: S.UploadPurpose[] = ['id_image', 'visitor_photo', 'equipment_entry', 'equipment_return', 'avatar'];
    if (!b.purpose || !purposes.includes(b.purpose)) return fail(400, 'validation', 'Unknown upload purpose');
    const folder = b.purpose === 'id_image' ? 'id' : b.purpose;
    const key = `${folder}/${nextId('f')}.jpg`;
    return json({ key, uploadUrl: `https://uploads.visitorpro.mock/${key}?sig=mock`, expiresIn: 60 } satisfies S.SignedUpload, 201);
  })),

  // The signed upload URL: the file body is accepted and dropped (the mock stores no images).
  http.put('https://uploads.visitorpro.mock/*', () => new HttpResponse(null, { status: 200 })),

  http.get(url('/files/:key'), orgRoute({}, ({ org, params, user, role }) => {
    const key = decodeURIComponent(param(params, 'key'));
    if (key.startsWith('id/')) {
      if (!can(role, 'id.view')) return fail(403, 'forbidden', 'Your role cannot view ID images');
      // Every view of an ID image is logged (PRD sections 2 and 9).
      audit(org.id, user, 'id.view', 'id_access', 'file', key, `${firstName(user.name)} viewed an ID image`);
    }
    return json({ url: `https://files.visitorpro.mock/${key}?sig=mock`, expiresIn: 60 } satisfies S.SignedFile);
  })),

  // ----- Settings -----
  http.get(url('/settings'), orgRoute({}, ({ org }) => json(db.current.settings[org.id] ?? null))),

  http.patch(url('/settings'), orgRoute({ action: 'org.manage' }, ({ org, body, user }) => {
    const current = db.current.settings[org.id];
    if (!current) return fail(404, 'not_found', 'Settings not found');
    const b = body as Partial<S.Settings>;
    if (b.retentionDays !== undefined && ![30, 90, 180, 365].includes(b.retentionDays)) return fail(400, 'validation', 'Retention must be 30, 90, 180 or 365 days');
    const booleans = ['requireIdScan', 'requirePhoto', 'hostApproval', 'consent', 'overstayAlerts', 'watchlistScreening'] as const;
    const FLAG_NAME: Record<(typeof booleans)[number], string> = {
      requireIdScan: 'Require ID scan',
      requirePhoto: 'Require visitor photo',
      hostApproval: 'Host approval',
      consent: 'Privacy consent and NDA',
      overstayAlerts: 'Overstay alerts',
      watchlistScreening: 'Watchlist screening',
    };
    for (const k of booleans) {
      if (typeof b[k] !== 'boolean' || b[k] === current[k]) continue;
      current[k] = b[k];
      audit(org.id, user, 'settings.policy', 'admin', 'org', org.id, `${firstName(user.name)} turned ${b[k] ? 'on' : 'off'} ${FLAG_NAME[k]}`);
    }
    if (b.retentionDays !== undefined) {
      current.retentionDays = b.retentionDays;
      org.retentionDays = b.retentionDays;
      audit(org.id, user, 'settings.retention', 'admin', 'org', org.id, `${firstName(user.name)} set ID image retention to ${b.retentionDays} days`);
    }
    if (b.photoPolicy !== undefined && b.photoPolicy !== current.photoPolicy) {
      if (!['off', 'optional', 'required'].includes(b.photoPolicy)) return fail(400, 'validation', 'Photo policy must be off, optional or required');
      current.photoPolicy = b.photoPolicy;
      org.photoPolicy = b.photoPolicy;
      audit(org.id, user, 'settings.photo_policy', 'admin', 'org', org.id, `${firstName(user.name)} set the photo policy to ${b.photoPolicy}`);
    }
    if (b.endOfDay !== undefined && b.endOfDay !== current.endOfDay) {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(b.endOfDay)) return fail(400, 'validation', 'End of day must be a time like 20:00');
      current.endOfDay = b.endOfDay;
      audit(org.id, user, 'settings.end_of_day', 'admin', 'org', org.id, `${firstName(user.name)} set the end of day to ${b.endOfDay}`);
    }
    return json(current);
  })),
];

function rollCall(orgId: string): S.RollCall | null {
  const ev = db.current.emergencies.find((e) => e.orgId === orgId && !e.endedAt);
  if (!ev) return null;
  const entries = visitsFor(orgId)
    .filter((v) => v.status === 'on_site' || v.status === 'overstay')
    .map((v) => {
      const m = ev.safe[v.id];
      return { visitId: v.id, name: v.visitor.name, company: v.visitor.company, hostName: v.hostName, safe: m?.safe ?? false, markedByName: m?.byName ?? null, markedAt: m?.at ?? null };
    });
  return { eventId: ev.id, startedAt: ev.startedAt, startedByName: ev.startedByName, endedAt: ev.endedAt, entries, syncedAt: nowIso() };
}
