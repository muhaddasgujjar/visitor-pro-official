import { api, ApiError } from '@/api';
import type { ScanAction, ScanResult, ScanResultKind } from '@/api/schema';
import { readGateList, validateLocally, type LocalScan } from '@/offline/gateList';
import type { QueueItem } from '@/offline/types';

/**
 * One scan result for the screen, whether the server answered or the phone checked its gate list.
 * Two outcomes exist only on the phone: no gate list saved yet, and a one-time code typed offline
 * (codes are checked by the server; offline the pass number works).
 */
export type ScanKind = ScanResultKind | 'no_list' | 'code_needs_connection';
export type ScanView = {
  result: ScanKind;
  action: ScanAction | null;
  blockedBy: 'revoked' | 'watchlist' | null;
  visitId: string | null;
  orgId: string | null;
  visitorName: string | null;
  company: string | null;
  hostName: string | null;
  passNumber: string | null;
  siteId: string | null;
  validFrom: string | null;
  validTo: string | null;
  /** When the result came from the phone: the time its gate list was made. */
  offlineListAt: string | null;
};

export type ScanInputKind = { token: string } | { code: string };

const empty: Omit<ScanView, 'result'> = {
  action: null,
  blockedBy: null,
  visitId: null,
  orgId: null,
  visitorName: null,
  company: null,
  hostName: null,
  passNumber: null,
  siteId: null,
  validFrom: null,
  validTo: null,
  offlineListAt: null,
};

export function fromServer(r: ScanResult): ScanView {
  return {
    result: r.result,
    action: r.action,
    blockedBy: r.blockedBy,
    visitId: r.visit?.id ?? r.pass?.visitId ?? null,
    orgId: r.pass?.orgId ?? r.visit?.orgId ?? null,
    visitorName: r.visit?.visitor.name ?? null,
    company: r.visit?.visitor.company || null,
    hostName: r.visit?.hostName ?? null,
    passNumber: r.pass?.number ?? null,
    siteId: r.pass?.siteId ?? null,
    validFrom: r.pass?.validFrom ?? null,
    validTo: r.pass?.validTo ?? null,
    offlineListAt: null,
  };
}

export function fromLocal(r: LocalScan, orgId: string, listAt: string): ScanView {
  const p = r.pass;
  return {
    result: r.result,
    action: r.action,
    blockedBy: r.blockedBy,
    visitId: p?.visitId ?? null,
    orgId,
    visitorName: p?.visitorName ?? null,
    company: p?.company ?? null,
    hostName: p?.hostName ?? null,
    passNumber: p?.number ?? null,
    siteId: p?.siteId ?? null,
    validFrom: p?.validFrom ?? null,
    validTo: p?.validTo ?? null,
    offlineListAt: listAt,
  };
}

/** What this phone already queued per visit, latest last: a second offline scan sees the new state. */
export function queuedByVisit(items: QueueItem[], userId: string | null): Record<string, 'checkIn' | 'checkOut'> {
  const out: Record<string, 'checkIn' | 'checkOut'> = {};
  for (const i of items) {
    if (i.userId !== userId || i.status !== 'pending' || !i.visitId) continue;
    if (i.kind === 'checkIn' || i.kind === 'checkOut') out[i.visitId] = i.kind;
  }
  return out;
}

/** A typed pass number (VP-0472), as opposed to a one-time code. */
const looksLikePassNumber = (code: string) => /^vp-\d+$/i.test(code.trim());

type Context = { offline: boolean; orgId: string; siteId: string | null; queued: Record<string, 'checkIn' | 'checkOut'>; now?: number };

/**
 * Looks a scanned token or a typed code up: with the server when online (UC-07), else against the
 * saved gate list (PRD section 10). A dropped connection falls back to the list too. Other errors
 * (signed out, no permission) are thrown for the screen to show.
 */
export async function lookupPass(input: ScanInputKind, ctx: Context): Promise<ScanView> {
  if (!ctx.offline) {
    try {
      const r = 'token' in input ? await api.passes.scan({ token: input.token, siteId: ctx.siteId }) : await api.passes.lookupCode({ code: input.code.trim(), siteId: ctx.siteId });
      return fromServer(r);
    } catch (e) {
      if (!(e instanceof ApiError && e.code === 'network')) throw e;
    }
  }
  if ('code' in input && !looksLikePassNumber(input.code)) return { ...empty, result: 'code_needs_connection' };
  const list = await readGateList();
  if (!list) return { ...empty, result: 'no_list' };
  const local = validateLocally(list, 'token' in input ? { token: input.token } : { number: input.code }, ctx.siteId, ctx.now ?? Date.now(), ctx.queued);
  return fromLocal(local, ctx.orgId, list.generatedAt);
}
