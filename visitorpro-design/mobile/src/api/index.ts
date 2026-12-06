import * as Crypto from 'expo-crypto';

import { MOCK_API_BASE } from '@/mocks/handlers';
import { createMockFetch } from '@/mocks/mockFetch';
import { useSessionStore } from '@/store/session';

import { createApiClient } from './client';
import type { ApiError } from './errors';

export * from './client';
export * from './errors';
export type * from './schema';

/** Set EXPO_PUBLIC_API_URL to a real backend; without it the app runs on the mock server. */
const configuredUrl = process.env.EXPO_PUBLIC_API_URL;
export const usingMockApi = !configuredUrl;

/**
 * The session service registers these at start-up. Registering instead of importing keeps
 * the API client free of a dependency on the session module (which itself calls the API).
 */
type SessionHooks = { refresh: () => Promise<boolean>; onError: (error: ApiError) => void };
let hooks: SessionHooks | null = null;

export function registerSessionHooks(next: SessionHooks): void {
  hooks = next;
}

export const newIdempotencyKey = () => Crypto.randomUUID();

export const api = createApiClient({
  baseUrl: configuredUrl ?? MOCK_API_BASE,
  // Simulated network latency in the app; none under Jest.
  fetch: usingMockApi ? createMockFetch({ latencyMs: process.env.NODE_ENV === 'test' ? 0 : 250 }) : (input, init) => fetch(input, init),
  getAccessToken: () => useSessionStore.getState().accessToken,
  getOrgId: () => useSessionStore.getState().orgId,
  refreshSession: () => hooks?.refresh() ?? Promise.resolve(false),
  onError: (error) => hooks?.onError(error),
  newIdempotencyKey,
});
