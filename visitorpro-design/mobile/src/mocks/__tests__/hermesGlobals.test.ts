/**
 * The mock server runs inside the app on Hermes, which lacks some web globals that Node has.
 * Load it with those globals removed, so an MSW upgrade that touches them at import time
 * (or while answering a request) fails here rather than on a phone.
 */
const missingOnHermes = ['BroadcastChannel', 'EventTarget', 'ReadableStream', 'TransformStream', 'WritableStream', 'structuredClone'] as const;

describe('mock server without browser-only globals', () => {
  const saved: Record<string, unknown> = {};

  beforeAll(() => {
    for (const name of missingOnHermes) {
      saved[name] = (globalThis as Record<string, unknown>)[name];
      delete (globalThis as Record<string, unknown>)[name];
    }
  });

  afterAll(() => {
    for (const name of missingOnHermes) (globalThis as Record<string, unknown>)[name] = saved[name];
  });

  it('imports and answers requests', async () => {
    let result: { visits: number } | undefined;
    await jest.isolateModulesAsync(async () => {
      const { createApiClient } = await import('@/api/client');
      const { MOCK_PASSWORD } = await import('../db');
      const { MOCK_API_BASE } = await import('../handlers');
      const { createMockFetch } = await import('../mockFetch');
      let token: string | null = null;
      let n = 0;
      const client = createApiClient({
        baseUrl: MOCK_API_BASE,
        fetch: createMockFetch({ latencyMs: 0 }),
        getAccessToken: () => token,
        getOrgId: () => 'org_crescent',
        newIdempotencyKey: () => `hermes-${++n}`,
      });
      token = (await client.auth.login({ username: 'imran.shah', password: MOCK_PASSWORD })).tokens.accessToken;
      await client.visits.checkIn('v_sana');
      result = { visits: (await client.visits.list({ status: 'on_site' })).items.length };
    });
    expect(missingOnHermes.every((name) => !(name in globalThis))).toBe(true);
    expect(result).toEqual({ visits: 4 });
  });
});
