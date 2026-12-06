import { MOCK_PASSWORD, resetDb } from '@/mocks/db';
import { MOCK_API_BASE } from '@/mocks/handlers';
import { createMockFetch } from '@/mocks/mockFetch';

import { buildUrl, createApiClient, type FetchLike } from '../client';
import { ApiError, friendlyMessage } from '../errors';

// Same MSW handlers and same in-process transport the app uses.
const mockFetch = createMockFetch({ latencyMs: 0 });
let keyCounter = 0;

beforeEach(() => {
  resetDb();
  keyCounter = 0;
});

type Session = { token: string | null; orgId: string | null };

function makeClient(session: Session, fetchImpl: FetchLike = mockFetch) {
  return createApiClient({
    baseUrl: MOCK_API_BASE,
    fetch: fetchImpl,
    getAccessToken: () => session.token,
    getOrgId: () => session.orgId,
    newIdempotencyKey: () => `key-${++keyCounter}`,
  });
}

async function signIn(username: string, orgId = 'org_crescent') {
  const session: Session = { token: null, orgId: null };
  const client = makeClient(session);
  const { tokens } = await client.auth.login({ username, password: MOCK_PASSWORD });
  session.token = tokens.accessToken;
  session.orgId = orgId;
  return { client, session, tokens };
}

async function expectApiError(promise: Promise<unknown>, code: string, status?: number) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ApiError);
  expect((error as ApiError).code).toBe(code);
  if (status) expect((error as ApiError).status).toBe(status);
}

describe('API client', () => {
  it('builds URLs without empty query values', () => {
    expect(buildUrl('https://x/v1/', '/visits', { status: 'on_site', q: '', cursor: undefined })).toBe('https://x/v1/visits?status=on_site');
  });

  it('sends bearer token, X-Org-Id and an idempotency key only on writes', async () => {
    const seen: { method: string; headers: Record<string, string> }[] = [];
    const session: Session = { token: 'tok', orgId: 'org_1' };
    const client = makeClient(session, async (_input, init) => {
      seen.push({ method: init?.method ?? 'GET', headers: init?.headers as Record<string, string> });
      return new Response(JSON.stringify({ items: [], nextCursor: null }), { status: 200 });
    });
    await client.visits.list();
    await client.visits.checkIn('v1');
    expect(seen[0]?.headers).toMatchObject({ Authorization: 'Bearer tok', 'X-Org-Id': 'org_1' });
    expect(seen[0]?.headers['Idempotency-Key']).toBeUndefined();
    expect(seen[1]?.headers['Idempotency-Key']).toBe('key-1');
  });

  it('turns a failed fetch into a network ApiError with a friendly message', async () => {
    const client = makeClient({ token: null, orgId: null }, async () => {
      throw new TypeError('Network request failed');
    });
    const error = await client.orgs.mine().catch((e: unknown) => e);
    expect((error as ApiError).code).toBe('network');
    expect(friendlyMessage(error)).toMatch(/No connection/);
  });

  it('retries once after a successful session refresh, keeping the idempotency key', async () => {
    const keys: (string | undefined)[] = [];
    let calls = 0;
    const client = createApiClient({
      baseUrl: MOCK_API_BASE,
      fetch: async (_i, init) => {
        calls += 1;
        keys.push((init?.headers as Record<string, string>)['Idempotency-Key']);
        return calls === 1
          ? new Response(JSON.stringify({ code: 'unauthorized', message: 'expired' }), { status: 401 })
          : new Response(JSON.stringify({ ok: true }), { status: 200 });
      },
      getAccessToken: () => 't',
      getOrgId: () => 'o',
      refreshSession: async () => true,
      newIdempotencyKey: () => 'fixed',
    });
    await client.alerts.markRead('a1');
    expect(calls).toBe(2);
    expect(keys).toEqual(['fixed', 'fixed']);
  });
});

describe('mock server: auth', () => {
  it('logs in and lists the organizations the user belongs to, with a role in each', async () => {
    const { client } = await signIn('sara.qureshi');
    const orgs = await client.orgs.mine();
    expect(orgs.map((o) => [o.name, o.role])).toEqual([
      ['Crescent Tech Park', 'admin'],
      ['Lakeview Hotel', 'staff'],
    ]);
  });

  it('locks the account on the fifth wrong password, even for the right password afterwards', async () => {
    const client = makeClient({ token: null, orgId: null });
    for (let i = 0; i < 4; i += 1) {
      await expectApiError(client.auth.login({ username: 'hamza.ali', password: 'wrong' }), 'unauthorized', 401);
    }
    await expectApiError(client.auth.login({ username: 'hamza.ali', password: 'wrong' }), 'locked_out', 423);
    await expectApiError(client.auth.login({ username: 'hamza.ali', password: MOCK_PASSWORD }), 'locked_out', 423);
  });

  it('refuses to log in a member whose access is turned off everywhere', async () => {
    const client = makeClient({ token: null, orgId: null });
    await expectApiError(client.auth.login({ username: 'zoya.rehman', password: MOCK_PASSWORD }), 'member_disabled', 403);
  });

  it('rotates refresh tokens: an old refresh token stops working', async () => {
    const { client, tokens } = await signIn('hamza.ali');
    const next = await client.auth.refresh(tokens.refreshToken);
    expect(next.refreshToken).not.toBe(tokens.refreshToken);
    await expectApiError(client.auth.refresh(tokens.refreshToken), 'unauthorized', 401);
  });

  it('rejects duplicate usernames on sign-up', async () => {
    const client = makeClient({ token: null, orgId: null });
    await expectApiError(
      client.auth.signup({ username: 'sara.qureshi', email: 'new@example.com', password: 'longenough', name: 'New' }),
      'username_taken',
      409,
    );
  });
});

describe('mock server: tenancy and roles', () => {
  it('refuses requests without a token', async () => {
    const client = makeClient({ token: null, orgId: 'org_crescent' });
    await expectApiError(client.visits.list(), 'unauthorized', 401);
  });

  it('refuses an organization the user does not belong to', async () => {
    const { client } = await signIn('hamza.ali', 'org_lakeview');
    await expectApiError(client.visits.list(), 'wrong_org', 403);
  });

  it('blocks a member who is disabled in the organization', async () => {
    const { client } = await signIn('sara.qureshi', 'org_lakeview');
    const imran = await signIn('imran.shah', 'org_lakeview');
    await imran.client.members.update('u_sara', { active: false });
    await expectApiError(client.visits.list(), 'unauthorized', 401);
  });

  it('applies the permission map: a guard cannot manage members, approve requests or edit the watchlist', async () => {
    const { client } = await signIn('imran.shah');
    await expectApiError(client.members.list(), 'forbidden', 403);
    await expectApiError(client.requests.list(), 'forbidden', 403);
    await expectApiError(client.watchlist.add({ name: 'X', reason: 'banned' }), 'forbidden', 403);
  });

  it('lets the same person act with a different role in another organization', async () => {
    const { client } = await signIn('imran.shah', 'org_lakeview');
    const members = await client.members.list();
    expect(members.items.length).toBeGreaterThan(0);
  });

  it('never lets the last admin be removed or demoted', async () => {
    const { client } = await signIn('sara.qureshi');
    await expectApiError(client.members.remove('u_sara'), 'last_admin', 409);
    await expectApiError(client.members.update('u_sara', { role: 'staff' }), 'last_admin', 409);
  });
});

describe('mock server: writes', () => {
  it('requires an Idempotency-Key on writes', async () => {
    const { session } = await signIn('hamza.ali');
    const res = await mockFetch(`${MOCK_API_BASE}/visits/v_sana/check-in`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.token}`, 'X-Org-Id': 'org_crescent', 'Content-Type': 'application/json' },
      body: '{}',
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: 'idempotency_key_required' });
  });

  it('replays the first response when a write is retried with the same key', async () => {
    const { client } = await signIn('hamza.ali');
    const first = await client.visits.checkIn('v_sana', { at: '2026-12-05T11:31:00.000Z' }, { idempotencyKey: 'same' });
    const again = await client.visits.checkIn('v_sana', {}, { idempotencyKey: 'same' });
    expect(again).toEqual(first);
    expect(first.inAt).toBe('2026-12-05T11:31:00.000Z');
    // A new key is a new request: the visitor is already on site (Milestone 8: its own code, so a queue treats it as done).
    await expectApiError(client.visits.checkIn('v_sana'), 'already_checked_in', 409);
  });

  it('filters and searches visits, never returning a full ID number', async () => {
    const { client } = await signIn('imran.shah');
    const onSite = await client.visits.list({ status: 'on_site' });
    expect(onSite.items.map((v) => v.visitor.name).sort()).toEqual(['Bilal Ahmed', 'Rina Sari', 'Usman Tariq']);
    const search = await client.visits.list({ q: 'rina' });
    expect(search.items).toHaveLength(1);
    expect(search.items[0]?.visitor.idNumberMasked).toBe('·····-·······-4821');
    expect(JSON.stringify(search)).not.toContain('35202-1234482-1');
  });

  it('pages lists with a cursor', async () => {
    const { client } = await signIn('hamza.ali');
    const page1 = await client.visits.list({ limit: 2 });
    expect(page1.items).toHaveLength(2);
    expect(page1.nextCursor).toBe('2');
    const total = (await client.visits.counts()).all;
    const page3 = await client.visits.list({ limit: 2, cursor: String(total - 1) });
    expect(page3.items).toHaveLength(1);
    expect(page3.nextCursor).toBeNull();
  });

  it('blocks a watchlist match at check-in and raises an alert', async () => {
    const { client } = await signIn('imran.shah');
    await expectApiError(
      client.visits.create({ visitor: { name: 'Kashif M.', phone: '+92 300 0000000', idType: 'cnic', idNumber: '12345-1234567-1' }, purpose: 'Meeting', consent: true, idImageKey: 'id/x.jpg' }),
      'watchlist_match',
      409,
    );
    const alerts = await client.alerts.list();
    expect(alerts.items[0]?.type).toBe('watchlist');
  });

  it('returns clear scan results: valid, wrong site, check-out, used, not found', async () => {
    const { client } = await signIn('imran.shah');
    expect((await client.passes.scan({ token: 'qr.v_sana.signed', siteId: 'site_main' })).result).toBe('valid');
    expect((await client.passes.scan({ token: 'qr.v_sana.signed', siteId: 'site_gate2' })).result).toBe('wrong_site');
    // Overstaying: the pass window has ended, but the visitor still scans out.
    expect(await client.passes.scan({ token: 'qr.v_bilal.signed', siteId: 'site_main' })).toMatchObject({ result: 'valid', action: 'check_out' });
    expect((await client.passes.scan({ token: 'qr.v_hira.signed', siteId: 'site_main' })).result).toBe('used');
    expect((await client.passes.scan({ token: 'forged', siteId: 'site_main' })).result).toBe('not_found');
  });
});

describe('mock server: equipment passes (PRD section 5)', () => {
  it('validates the driver CNIC and needs at least one item', async () => {
    const { client } = await signIn('hamza.ali');
    const base = { driverName: 'Asif', phone: '+92 321 1112223', plate: 'lhr-1', vehicleType: 'Van', people: 2, purpose: 'Event setup', direction: 'in' as const };
    await expectApiError(client.equipment.create({ ...base, driverCnic: '1234512345671', items: [{ name: 'Speakers', qty: 4 }] }), 'validation', 400);
    await expectApiError(client.equipment.create({ ...base, driverCnic: '12345-1234567-1', items: [] }), 'validation', 400);
    const pass = await client.equipment.create({ ...base, driverCnic: '12345-1234567-1', items: [{ name: 'Speakers', qty: 4 }] });
    expect(pass.status).toBe('out_on_site');
    expect(pass.plate).toBe('LHR-1');
    expect(pass.driverIdMasked).toBe('·····-·······-5671');
  });

  it('lets a guard issue a pass at the gate (admin, staff and guard create)', async () => {
    const { client } = await signIn('imran.shah');
    const pass = await client.equipment.create({
      driverName: 'Bashir', driverCnic: '12345-1234567-1', phone: '+92 300 1112223', plate: 'LEA-5521',
      vehicleType: 'Van', people: 1, purpose: 'Supplier delivery', direction: 'in', items: [{ name: 'Crates', qty: 10 }],
    });
    expect(pass.status).toBe('out_on_site');
  });

  it('only lets a guard or admin verify, and needs a note on a mismatch', async () => {
    const staff = await signIn('hamza.ali');
    await expectApiError(
      staff.client.equipment.returnCheck('eq_1', { items: [], vehicleChecks: [true, true, true] }),
      'forbidden',
      403,
    );
    const guard = await signIn('imran.shah');
    const mismatch = { items: [{ itemId: 'it_1', qtyReturned: 4 }, { itemId: 'it_2', qtyReturned: 18 }], vehicleChecks: [true, true, true] as [boolean, boolean, boolean] };
    await expectApiError(guard.client.equipment.returnCheck('eq_1', mismatch), 'note_required', 400);
    const closed = await guard.client.equipment.returnCheck('eq_1', { ...mismatch, note: '2 cables missing' });
    expect(closed.status).toBe('issue');
    const issues = await guard.client.equipment.list({ tab: 'issues' });
    // Newest first: eq_1 joins the seeded Issue pass eq_3.
    expect(issues.items.map((e) => e.id)).toEqual(['eq_1', 'eq_3']);
  });

  it('enforces a required photo policy', async () => {
    const { client } = await signIn('imran.shah', 'org_lakeview');
    await expectApiError(
      client.equipment.create({
        driverName: 'Bashir', driverCnic: '12345-1234567-1', phone: '+92 300 1112223', plate: 'LEA-5521',
        vehicleType: 'Van', people: 1, purpose: 'Supplier delivery', direction: 'in', items: [{ name: 'Crates', qty: 10 }],
      }),
      'equipment_photo_required',
      400,
    );
  });
});

describe('mock server: audit', () => {
  it('logs every ID image view and lets only admins read the log', async () => {
    const guard = await signIn('imran.shah');
    await guard.client.files.get('id/abc.jpg');
    await expectApiError(guard.client.audit.list(), 'forbidden', 403);
    const admin = await signIn('sara.qureshi');
    const log = await admin.client.audit.list({ type: 'id_access' });
    expect(log.items[0]?.summary).toBe('Imran viewed an ID image');
    const csv = await admin.client.audit.exportCsv('id_access');
    expect(csv.split('\n')[0]).toBe('at,actor,action,type,target_type,target_id,summary');
  });
});
