/**
 * The browser session: the access token (in memory only), the signed-in user, their organizations and
 * the active one. The refresh token stays in an httpOnly cookie that only /api/session reads.
 *
 * Refreshing rotates the refresh token, and the API treats a reused one as stolen (it ends every
 * session of the family). So only one refresh runs at a time: one per tab (a shared promise) and one
 * across tabs (the Web Locks API), each tab reading the cookie after the previous tab replaced it.
 */
import { createStore, type StoreApi } from 'zustand/vanilla';

import { createApiClient, type FetchLike } from '@/api/client';
import { ApiError, isErrorBody } from '@/api/errors';
import type { MyOrganization, User } from '@/api/schema';

import { canUseConsole } from './access';
import { PUBLIC_API_URL } from './config';
import type { GoogleIntent } from './google';

export type SessionStatus = 'loading' | 'signedOut' | 'signedIn';

export type SessionState = {
  status: SessionStatus;
  accessToken: string | null;
  user: User | null;
  orgs: MyOrganization[];
  orgId: string | null;
  /** Why the last session ended on its own (e.g. member_disabled), for the sign-in screen. */
  endedBecause: ApiError['code'] | null;
};

export type SessionDeps = {
  /** Calls to the API (direct from the browser). */
  fetch: FetchLike;
  /** Calls to this app's /api/session routes. */
  sessionFetch: FetchLike;
  apiUrl: string;
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
  /** Runs fn while holding a lock shared by every tab of this site. */
  withLock: <T>(fn: () => Promise<T>) => Promise<T>;
  newId: () => string;
  /** Leaves for another site (Google). */
  leave: (url: string) => void;
};

const ORG_KEY = 'vp.orgId';
/** Refresh this long before the access token runs out. */
const REFRESH_EARLY_MS = 60_000;

const initial: SessionState = { status: 'loading', accessToken: null, user: null, orgs: [], orgId: null, endedBecause: null };

async function toError(res: Response): Promise<ApiError> {
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  return isErrorBody(body) ? new ApiError(body.code, body.message, res.status) : new ApiError('unknown', `Request failed with ${res.status}`, res.status);
}

export function createSession(deps: SessionDeps) {
  const store: StoreApi<SessionState> = createStore<SessionState>(() => initial);
  let inFlight: Promise<boolean> | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const session = (path: string, init: RequestInit = {}) =>
    deps.sessionFetch(`/api/session${path}`, {
      ...init,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-VisitorPro': '1', ...(init.headers as Record<string, string> | undefined) },
    });

  function schedule(expiresIn: number) {
    if (timer) clearTimeout(timer);
    const wait = Math.max(expiresIn * 1000 - REFRESH_EARLY_MS, 10_000);
    timer = setTimeout(() => void refresh(), wait);
  }

  function end(reason: ApiError['code'] | null) {
    if (timer) clearTimeout(timer);
    timer = null;
    store.setState({ ...initial, status: 'signedOut', endedBecause: reason });
  }

  /** Gets a new access token from the cookie. False when there is no usable session. */
  function refresh(): Promise<boolean> {
    inFlight ??= deps
      .withLock(async () => {
        let res: Response;
        try {
          res = await session('/refresh', { method: 'POST' });
        } catch {
          return false;
        }
        if (!res.ok) {
          const e = await toError(res);
          if (res.status === 401 || res.status === 403) end(e.code === 'unauthorized' ? null : e.code);
          return false;
        }
        const { accessToken, expiresIn } = (await res.json()) as { accessToken: string; expiresIn: number };
        store.setState({ accessToken });
        schedule(expiresIn);
        return true;
      })
      .finally(() => {
        inFlight = null;
      });
    return inFlight;
  }

  const api = createApiClient({
    baseUrl: deps.apiUrl,
    fetch: deps.fetch,
    getAccessToken: () => store.getState().accessToken,
    getOrgId: () => store.getState().orgId,
    refreshSession: refresh,
    onError: (e) => {
      // Turned off in this organization: reload the list; the console then offers the others.
      // If that fails too (turned off everywhere), the session ends and sign-in says why.
      if (e.code === 'member_disabled' && store.getState().status === 'signedIn') {
        loadAccount().catch((err: unknown) => end(err instanceof ApiError ? err.code : 'member_disabled'));
      }
    },
    newIdempotencyKey: deps.newId,
  });

  function pickOrg(orgs: MyOrganization[], wanted: string | null): string | null {
    if (wanted && orgs.some((o) => o.id === wanted)) return wanted;
    return (orgs.find((o) => canUseConsole(o.role)) ?? orgs[0])?.id ?? null;
  }

  async function loadAccount(user?: User) {
    const [me, orgs] = await Promise.all([user ? Promise.resolve(user) : api.me.get(), api.orgs.mine()]);
    const orgId = pickOrg(orgs, store.getState().orgId ?? deps.storage?.getItem(ORG_KEY) ?? null);
    if (orgId) deps.storage?.setItem(ORG_KEY, orgId);
    store.setState({ status: 'signedIn', user: me, orgs, orgId, endedBecause: null });
  }

  /** On page load: resume the session from the cookie, if there is one. */
  async function bootstrap() {
    if (!(await refresh())) {
      if (store.getState().status === 'loading') end(null);
      return;
    }
    try {
      await loadAccount();
    } catch (e) {
      end(e instanceof ApiError ? e.code : 'unknown');
    }
  }

  /** Throws ApiError (wrong_password, locked_out, member_disabled, rate_limited, …). */
  async function signIn(username: string, password: string) {
    let res: Response;
    try {
      res = await session('', { method: 'POST', body: JSON.stringify({ username, password }) });
    } catch {
      throw new ApiError('network', 'Network request failed', 0);
    }
    if (!res.ok) throw await toError(res);
    const { user, accessToken, expiresIn } = (await res.json()) as { user: User; accessToken: string; expiresIn: number };
    store.setState({ accessToken });
    schedule(expiresIn);
    await loadAccount(user);
  }

  /** Goes to Google to sign in, or to connect Google to the signed-in account. */
  async function startGoogle(intent: GoogleIntent) {
    let res: Response;
    try {
      res = await session('/google/start', { method: 'POST', body: JSON.stringify({ intent }) });
    } catch {
      throw new ApiError('network', 'Network request failed', 0);
    }
    if (!res.ok) throw await toError(res);
    deps.leave(((await res.json()) as { url: string }).url);
  }

  /** Back from Google. Throws ApiError (invalid_google_token, account_exists, identity_taken, …). */
  async function finishGoogle(idToken: string, state: string): Promise<'signedIn' | 'connected'> {
    const token = store.getState().accessToken;
    let res: Response;
    try {
      res = await session('/google', { method: 'POST', body: JSON.stringify({ idToken, state }), headers: token ? { Authorization: `Bearer ${token}` } : {} });
    } catch {
      throw new ApiError('network', 'Network request failed', 0);
    }
    if (!res.ok) throw await toError(res);
    const body = (await res.json()) as { connected: true } | { user: User; accessToken: string; expiresIn: number };
    if ('connected' in body) return 'connected';
    store.setState({ accessToken: body.accessToken });
    schedule(body.expiresIn);
    await loadAccount(body.user);
    return 'signedIn';
  }

  async function signOut() {
    const token = store.getState().accessToken;
    try {
      await session('', { method: 'DELETE', headers: token ? { Authorization: `Bearer ${token}` } : {} });
    } catch {
      // The cookie may outlive a failed call; the access token is dropped either way.
    }
    end(null);
  }

  function selectOrg(orgId: string) {
    if (!store.getState().orgs.some((o) => o.id === orgId)) return;
    deps.storage?.setItem(ORG_KEY, orgId);
    store.setState({ orgId });
  }

  return { store, api, bootstrap, signIn, startGoogle, finishGoogle, signOut, refresh, selectOrg, reloadAccount: () => loadAccount() };
}

export type Session = ReturnType<typeof createSession>;

/** The browser's dependencies. */
export function browserDeps(): SessionDeps {
  return {
    fetch: (u, i) => fetch(u, i),
    sessionFetch: (u, i) => fetch(u, i),
    apiUrl: PUBLIC_API_URL,
    storage: typeof window === 'undefined' ? null : window.localStorage,
    withLock: (fn) =>
      typeof navigator !== 'undefined' && navigator.locks ? navigator.locks.request('vp-session-refresh', fn) : fn(),
    newId: () => crypto.randomUUID(),
    leave: (url) => window.location.assign(url),
  };
}
