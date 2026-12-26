/**
 * Runs the console against the mobile app's mock API (the same contract as the real API): the
 * browser's calls go straight to the mock, and /api/session calls go through this app's real route
 * handlers, which reach the mock as the Next.js server would.
 */
import { NextRequest } from 'next/server';
import { vi } from 'vitest';

import type { FetchLike } from '@/api/client';
import { MOCK_PASSWORD, resetDb } from '@/mocks/db';
import { createMockFetch } from '@/mocks/mockFetch';
import { MOCK_API_BASE } from '@/mocks/runtime';

import * as googleRoute from '~/app/api/session/google/route';
import * as googleStartRoute from '~/app/api/session/google/start/route';
import * as refreshRoute from '~/app/api/session/refresh/route';
import * as sessionRoute from '~/app/api/session/route';
import { createSession, type SessionDeps } from '~/lib/session';

export { MOCK_PASSWORD };

export const apiFetch = createMockFetch({ latencyMs: 0 });

/** Calls the session route handlers like the browser would (same origin, with the app's header). */
export const sessionFetch: FetchLike = async (input, init = {}) => {
  const req = new NextRequest(new URL(input, 'http://localhost:3001'), {
    method: init.method,
    headers: { 'sec-fetch-site': 'same-origin', ...(init.headers as Record<string, string>) },
    body: init.body as BodyInit | undefined,
  });
  const path = new URL(req.url).pathname;
  if (path === '/api/session/refresh' && req.method === 'POST') return refreshRoute.POST(req);
  if (path === '/api/session/google/start' && req.method === 'POST') return googleStartRoute.POST(req);
  if (path === '/api/session/google' && req.method === 'POST') return googleRoute.POST(req);
  if (path === '/api/session' && req.method === 'POST') return sessionRoute.POST(req);
  if (path === '/api/session' && req.method === 'DELETE') return sessionRoute.DELETE(req);
  return new Response(null, { status: 405 });
};

let lockChain = Promise.resolve();

export function testDeps(over: Partial<SessionDeps> = {}): SessionDeps {
  const store = new Map<string, string>();
  return {
    fetch: apiFetch,
    sessionFetch,
    apiUrl: MOCK_API_BASE,
    storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: (k) => void store.delete(k) },
    // Like navigator.locks: one holder at a time, in order.
    withLock: <T,>(fn: () => Promise<T>) => {
      const run = lockChain.then(fn);
      lockChain = run.then(
        () => undefined,
        () => undefined,
      );
      return run;
    },
    newId: () => crypto.randomUUID(),
    leave: () => undefined,
    ...over,
  };
}

/** A fresh mock database; the route handlers reach it through the stubbed global fetch. */
export function resetMockApi() {
  resetDb();
  process.env.API_URL = MOCK_API_BASE;
  vi.stubGlobal('fetch', apiFetch);
}

export async function signedIn(username: string, deps?: Partial<SessionDeps>) {
  const session = createSession(testDeps(deps));
  await session.signIn(username, MOCK_PASSWORD);
  return session;
}
