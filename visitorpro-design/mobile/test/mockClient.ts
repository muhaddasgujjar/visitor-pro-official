import { createApiClient } from '@/api/client';
import { ApiError } from '@/api/errors';
import { MOCK_PASSWORD } from '@/mocks/db';
import { MOCK_API_BASE } from '@/mocks/handlers';
import { createMockFetch } from '@/mocks/mockFetch';

/** A typed API client on the in-process mock server, signed in as a seed user. */
const mockFetch = createMockFetch({ latencyMs: 0 });
let keyCounter = 0;

/** A client with no session: the signed-out endpoints (log-in, forgot password). */
export function anonymousClient() {
  return createApiClient({
    baseUrl: MOCK_API_BASE,
    fetch: mockFetch,
    getAccessToken: () => null,
    getOrgId: () => null,
    newIdempotencyKey: () => `mock-key-${++keyCounter}`,
  });
}

export async function signInAs(username: string, orgId = 'org_crescent') {
  const session = { token: null as string | null, orgId: null as string | null };
  const client = createApiClient({
    baseUrl: MOCK_API_BASE,
    fetch: mockFetch,
    getAccessToken: () => session.token,
    getOrgId: () => session.orgId,
    newIdempotencyKey: () => `mock-key-${++keyCounter}`,
  });
  session.token = (await client.auth.login({ username, password: MOCK_PASSWORD })).tokens.accessToken;
  session.orgId = orgId;
  return client;
}

export async function expectApiError(promise: Promise<unknown>, code: string, status?: number) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ApiError);
  expect((error as ApiError).code).toBe(code);
  if (status) expect((error as ApiError).status).toBe(status);
}
