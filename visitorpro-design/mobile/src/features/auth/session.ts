/**
 * Session service: sign-up, log-in, restore on start, refresh-token rotation, sign-out and
 * organization switching. Tokens are written to secure storage only (CLAUDE.md rule 3).
 */
import { api, isApiError, registerSessionHooks, type ApiError } from '@/api';
import type { AuthResponse, AuthTokens, MyOrganization, SignupInput, User } from '@/api/schema';
import { queryClient } from '@/lib/queryClient';
import { tokenStorage } from '@/lib/secureStorage';
import { readJson, storageKeys, writeJson } from '@/lib/storage';
import { initialSessionState, useSessionStore, type SignOutReason } from '@/store/session';
import { clearOfflineCache } from '@/offline/gateList';
import { unregisterDevice } from '@/features/alerts/push';

type SessionCache = { user: User; orgs: MyOrganization[] };

const get = () => useSessionStore.getState();
const set = useSessionStore.setState;

async function pickOrg(userId: string, orgs: MyOrganization[], preferred?: string | null): Promise<string | null> {
  const last = preferred ?? (await readJson<string>(storageKeys.lastOrg(userId)));
  return orgs.find((o) => o.id === last)?.id ?? orgs[0]?.id ?? null;
}

async function cacheSession(user: User, orgs: MyOrganization[]) {
  await writeJson(storageKeys.lastUserId, user.id);
  await writeJson(storageKeys.sessionCache(user.id), { user, orgs } satisfies SessionCache);
}

async function storeTokens(tokens: Pick<AuthTokens, 'accessToken' | 'refreshToken'>, keep: boolean) {
  set({ accessToken: tokens.accessToken, refreshToken: tokens.refreshToken });
  if (keep) await tokenStorage.save(tokens);
  else await tokenStorage.clear();
}

/** Loads the profile and organizations for the current tokens and opens the session. */
async function openSession(user: User | null, preferredOrg?: string | null) {
  const me = user ?? (await api.me.get());
  const orgs = await api.orgs.mine();
  const orgId = await pickOrg(me.id, orgs, preferredOrg);
  if (orgId) await writeJson(storageKeys.lastOrg(me.id), orgId);
  await cacheSession(me, orgs);
  set({ status: 'signedIn', user: me, orgs, orgId, restoredOffline: false, signOutReason: null });
}

function reasonFor(error: unknown): SignOutReason {
  return isApiError(error) && error.code === 'member_disabled' ? 'disabled' : 'expired';
}

/** On app start: rotate the stored refresh token, reload the profile and reopen the last organization. */
export async function restoreSession(): Promise<void> {
  set({ ...initialSessionState, status: 'restoring' });
  let stored: { accessToken: string | null; refreshToken: string | null };
  try {
    stored = await tokenStorage.read();
  } catch {
    // Storage that cannot be read must not leave the app on the splash screen: start signed out.
    set({ status: 'signedOut' });
    return;
  }
  if (!stored.refreshToken) {
    set({ status: 'signedOut' });
    return;
  }
  try {
    const tokens = await api.auth.refresh(stored.refreshToken);
    await storeTokens(tokens, true);
    await openSession(null);
  } catch (error) {
    if (isApiError(error) && error.code === 'network') {
      // Offline start: reopen from the device cache; requests refresh once the network is back.
      const userId = await readJson<string>(storageKeys.lastUserId);
      const cache = userId ? await readJson<SessionCache>(storageKeys.sessionCache(userId)) : null;
      if (cache) {
        set({
          status: 'signedIn',
          user: cache.user,
          orgs: cache.orgs,
          orgId: await pickOrg(cache.user.id, cache.orgs),
          accessToken: stored.accessToken,
          refreshToken: stored.refreshToken,
          restoredOffline: true,
        });
        return;
      }
      set({ status: 'signedOut' });
      return;
    }
    await tokenStorage.clear();
    set({ ...initialSessionState, status: 'signedOut', signOutReason: reasonFor(error) });
  }
}

export async function signIn(username: string, password: string, keepSignedIn = true): Promise<void> {
  const res = await api.auth.login({ username: username.trim().toLowerCase(), password });
  await completeSignIn(res, keepSignedIn);
}

export async function signUp(input: SignupInput): Promise<void> {
  const res = await api.auth.signup({ ...input, username: input.username.trim().toLowerCase() });
  await completeSignIn(res, true);
}

/** Sign in with a Google ID token; true when this made a new account (onboarding comes next). */
export async function signInWithGoogle(idToken: string, keepSignedIn = true): Promise<boolean> {
  const res = await api.auth.google({ idToken });
  await completeSignIn(res, keepSignedIn);
  return res.created;
}

async function completeSignIn(res: AuthResponse, keepSignedIn: boolean) {
  set({ keepSignedIn });
  await storeTokens(res.tokens, keepSignedIn);
  await openSession(res.user);
}

let refreshing: Promise<boolean> | null = null;

/**
 * Rotates the refresh token. Concurrent callers share one request, because a rotated token
 * cannot be used twice. A refused refresh signs the user out with the reason.
 */
export function refreshSession(): Promise<boolean> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    const refreshToken = get().refreshToken;
    if (!refreshToken) return false;
    try {
      const tokens = await api.auth.refresh(refreshToken);
      await storeTokens(tokens, get().keepSignedIn);
      if (get().restoredOffline) await openSession(get().user, get().orgId);
      return true;
    } catch (error) {
      if (isApiError(error) && error.code === 'network') return false;
      await signOut(reasonFor(error), { remote: false });
      return false;
    }
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

export async function signOut(reason: SignOutReason = null, { remote = true } = {}): Promise<void> {
  const { refreshToken, accessToken } = get();
  // This phone stops receiving the member's pushes (before the access token is dropped).
  if (remote) await unregisterDevice();
  if (remote && refreshToken && accessToken) {
    // Revoke on the server; signing out locally must not wait for or depend on it.
    api.auth.logout(refreshToken).catch(() => undefined);
  }
  await tokenStorage.clear();
  queryClient.clear();
  // The gate list and roll call hold visitor names: they leave with the member.
  await clearOfflineCache().catch(() => undefined);
  set({ ...initialSessionState, status: 'signedOut', signOutReason: reason });
}

/** Swaps every organization-scoped screen to another organization. */
export async function switchOrg(orgId: string): Promise<void> {
  const { orgs, user, orgId: current } = get();
  if (!orgs.some((o) => o.id === orgId) || orgId === current) return;
  // Drop the old organization's cached data; it must never show under the new one.
  queryClient.removeQueries({ predicate: (q) => q.queryKey[0] === 'org' && q.queryKey[1] !== orgId });
  set({ orgId });
  if (user) await writeJson(storageKeys.lastOrg(user.id), orgId);
}

/** Reloads the organization list (after creating or joining one) and optionally makes one active. */
export async function reloadOrgs(activate?: string): Promise<MyOrganization[]> {
  const orgs = await api.orgs.mine();
  const { user, orgId } = get();
  set({ orgs });
  if (user) await cacheSession(user, orgs);
  if (activate && orgs.some((o) => o.id === activate)) await switchOrg(activate);
  else if (!orgs.some((o) => o.id === orgId)) set({ orgId: orgs[0]?.id ?? null });
  return orgs;
}

export function setUser(user: User): void {
  set({ user });
  const { orgs } = get();
  cacheSession(user, orgs).catch(() => undefined);
}

/** Signs the user out when the server says their access is gone, wherever the request came from. */
export function handleApiError(error: ApiError): void {
  if (get().status !== 'signedIn') return;
  if (error.code === 'member_disabled') signOut('disabled', { remote: false }).catch(() => undefined);
  else if (error.code === 'unauthorized' && error.status === 401) signOut('expired', { remote: false }).catch(() => undefined);
}

registerSessionHooks({ refresh: refreshSession, onError: handleApiError });
