import { createApiClient } from '@/api/client';

import { MOCK_PASSWORD, resetDb } from '../db';
import { MOCK_API_BASE } from '../handlers';
import { createMockFetch } from '../mockFetch';

// The in-app transport: handlers answer in-process through MSW getResponse, with no interception.
describe('createMockFetch', () => {
  beforeEach(() => resetDb());

  it('serves the API from the handlers without a network', async () => {
    let token: string | null = null;
    const client = createApiClient({
      baseUrl: MOCK_API_BASE,
      fetch: createMockFetch({ latencyMs: 0 }),
      getAccessToken: () => token,
      getOrgId: () => 'org_crescent',
      newIdempotencyKey: () => String(Math.random()),
    });
    const { tokens } = await client.auth.login({ username: 'hamza.ali', password: MOCK_PASSWORD });
    token = tokens.accessToken;
    const visits = await client.visits.list();
    // One page of the default size; the seed has more.
    expect(visits.items).toHaveLength(20);
    expect(visits.nextCursor).toBe('20');
  });

  it('answers unknown routes with a not_found error body', async () => {
    const res = await createMockFetch({ latencyMs: 0 })(`${MOCK_API_BASE}/nope`);
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ code: 'not_found' });
  });
});
