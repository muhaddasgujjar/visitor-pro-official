import { create } from 'zustand';

import type { MyOrganization, User } from '@/api/schema';
import type { Role } from '@/lib/permissions';

export type SessionStatus = 'restoring' | 'signedOut' | 'signedIn';
/** Why the user was signed out, so the log-in screen can say so clearly. */
export type SignOutReason = 'disabled' | 'expired' | null;

type SessionState = {
  status: SessionStatus;
  user: User | null;
  /** Kept in memory for requests; persisted only in secure storage. */
  accessToken: string | null;
  refreshToken: string | null;
  /** When false the tokens live in memory only and the next app start asks for the password. */
  keepSignedIn: boolean;
  orgs: MyOrganization[];
  orgId: string | null;
  /** The session was restored from the device cache because the network was unreachable. */
  restoredOffline: boolean;
  signOutReason: SignOutReason;
};

export const initialSessionState: SessionState = {
  status: 'restoring',
  user: null,
  accessToken: null,
  refreshToken: null,
  keepSignedIn: true,
  orgs: [],
  orgId: null,
  restoredOffline: false,
  signOutReason: null,
};

export const useSessionStore = create<SessionState>(() => initialSessionState);

export function selectActiveOrg(s: SessionState): MyOrganization | null {
  return s.orgs.find((o) => o.id === s.orgId) ?? null;
}

export function useActiveOrg(): MyOrganization | null {
  return useSessionStore(selectActiveOrg);
}

export function useRole(): Role | null {
  return useSessionStore((s) => selectActiveOrg(s)?.role ?? null);
}
