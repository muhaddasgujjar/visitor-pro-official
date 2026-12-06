import { create } from 'zustand';

import { api } from '@/api';
import type { GateList, GatePass } from '@/api/schema';
import { sha256Hex } from '@/lib/sha256';
import { useSessionStore } from '@/store/session';

import { getCacheStore, resetCacheStore } from './cacheStore';

/**
 * The offline gate list (PRD section 10): what a gate phone scans against without a connection.
 * Refreshed whenever the phone is online at the scan screen; kept in SQLite so it survives a restart;
 * wiped on sign-out. It holds hashes of the QR tokens, never the tokens, and no ID data.
 */
type GateState = { lists: Record<string, GateList> };
export const useGateStore = create<GateState>(() => ({ lists: {} }));

const keyOf = (userId: string, orgId: string) => `${userId}:${orgId}`;

function current(): { userId: string; orgId: string } | null {
  const { user, orgId } = useSessionStore.getState();
  return user && orgId ? { userId: user.id, orgId } : null;
}

/** The list for the signed-in member and organization: from memory, else from the phone. */
export async function readGateList(): Promise<GateList | null> {
  const who = current();
  if (!who) return null;
  const k = keyOf(who.userId, who.orgId);
  const inMemory = useGateStore.getState().lists[k];
  if (inMemory) return inMemory;
  const saved = await (await getCacheStore()).read<GateList>(who.userId, who.orgId, 'gateList');
  if (saved) useGateStore.setState((s) => ({ lists: { ...s.lists, [k]: saved } }));
  return saved;
}

/** Downloads a fresh list. Throws when offline; callers keep the saved one. */
export async function refreshGateList(): Promise<GateList> {
  const who = current();
  if (!who) throw new Error('Not signed in');
  const list = await api.passes.gateList();
  // The member may have switched organization while the request was out.
  const now = current();
  if (now?.userId === who.userId && now.orgId === who.orgId) {
    await (await getCacheStore()).write(who.userId, who.orgId, 'gateList', list);
    useGateStore.setState((s) => ({ lists: { ...s.lists, [keyOf(who.userId, who.orgId)]: list } }));
  }
  return list;
}

/** Sign-out: the names on the gate list and the roll call must not stay on the phone. */
export async function clearOfflineCache(): Promise<void> {
  useGateStore.setState({ lists: {} });
  await (await getCacheStore()).clear();
}

/** Tests: a restart drops memory, not the saved list. */
export function resetGateMemory(): void {
  useGateStore.setState({ lists: {} });
  resetCacheStore();
}

export type LocalScanInput = { token: string } | { number: string };

export type LocalScan = {
  result: 'valid' | 'expired' | 'not_yet_valid' | 'wrong_site' | 'blocked' | 'not_found' | 'used';
  action: 'check_in' | 'check_out' | null;
  blockedBy: 'revoked' | 'watchlist' | null;
  pass: GatePass | null;
};

/** Must match the server's EARLY_ARRIVAL_MS. */
export const EARLY_ARRIVAL_MS = 2 * 3_600_000;

/**
 * The server's scan rules, applied to the saved list. `queued` is what this phone already did offline
 * for a visit (its latest queued check-in or check-out), so a second scan reads the visitor's new state.
 */
export function validateLocally(
  list: GateList,
  input: LocalScanInput,
  siteId: string | null,
  now: number,
  queued: Record<string, 'checkIn' | 'checkOut'> = {},
): LocalScan {
  const pass =
    'token' in input
      ? list.passes.find((p) => p.tokenHash === sha256Hex(input.token))
      : list.passes.find((p) => p.number === input.number.trim().toUpperCase());
  const none = { action: null, blockedBy: null } as const;
  if (!pass) return { result: 'not_found', pass: null, ...none };
  if (pass.status === 'revoked') return { result: 'blocked', pass, action: null, blockedBy: 'revoked' };
  if (pass.blocked) return { result: 'blocked', pass, action: null, blockedBy: 'watchlist' };
  const done = queued[pass.visitId];
  const visitStatus = done === 'checkOut' ? 'left' : done === 'checkIn' ? 'on_site' : pass.visitStatus;
  if (visitStatus === 'left' || visitStatus === 'declined') return { result: 'used', pass, ...none };
  if (siteId && pass.siteId !== siteId) return { result: 'wrong_site', pass, ...none };
  if (visitStatus === 'on_site' || visitStatus === 'overstay') return { result: 'valid', pass, action: 'check_out', blockedBy: null };
  if (pass.status !== 'active' || Date.parse(pass.validTo) < now) return { result: 'expired', pass, ...none };
  if (Date.parse(pass.validFrom) - EARLY_ARRIVAL_MS > now) return { result: 'not_yet_valid', pass, ...none };
  return { result: 'valid', pass, action: 'check_in', blockedBy: null };
}
