/** Idempotency-Key (contract section 4): required on writes, replays the stored answer, never runs twice. */
import { randomUUID } from 'node:crypto';

import { freshOrg, newAccount, sqlAs, startApp, uniqueName, type TestApp } from './helpers';

let t: TestApp;
beforeAll(async () => {
  t = await startApp();
});
afterAll(() => t.close());

it('requires the header on every write, signed in or not', async () => {
  const p = await newAccount(t);
  const signedIn = await t.call('PATCH', '/me', { token: p.token, key: null, body: { title: 'x' } });
  expect([signedIn.status, signedIn.body.code]).toEqual([400, 'idempotency_key_required']);
  const signedOut = await t.call('POST', '/auth/login', { key: null, body: { username: 'sara.qureshi', password: 'visitorpro' } });
  expect(signedOut.body.code).toBe('idempotency_key_required');
  expect((await t.call('GET', '/me', { token: p.token })).status).toBe(200);
});

it('replays a write instead of running it again', async () => {
  const p = await newAccount(t);
  const key = randomUUID();
  const body = { name: `Org ${uniqueName('i')}`, type: 'hotel', size: '11-50', siteName: 'Lobby' };
  const first = await t.call('POST', '/orgs', { token: p.token, key, body });
  const second = await t.call('POST', '/orgs', { token: p.token, key, body });
  expect(first.status).toBe(201);
  expect(second.status).toBe(201);
  expect(second.headers['idempotent-replay']).toBe('true');
  expect(first.headers['idempotent-replay']).toBeUndefined();
  expect(second.body).toEqual(first.body);
  expect((await t.call('GET', '/orgs/mine', { token: p.token })).body).toHaveLength(1);
});

it('replays a 204 without a body', async () => {
  const o = await freshOrg(t);
  const key = randomUUID();
  const first = await t.call('DELETE', `/members/${o.guard.id}`, { token: o.admin.token, org: o.orgId, key });
  const second = await t.call('DELETE', `/members/${o.guard.id}`, { token: o.admin.token, org: o.orgId, key });
  expect([first.status, second.status]).toEqual([204, 204]);
  expect(second.headers['idempotent-replay']).toBe('true');
  // Without the key, the same delete is a new request: the member is gone.
  expect((await t.call('DELETE', `/members/${o.guard.id}`, { token: o.admin.token, org: o.orgId })).status).toBe(404);
});

it('replays an error the route raised', async () => {
  const p = await newAccount(t);
  const key = randomUUID();
  const first = await t.call('POST', '/orgs/join', { token: p.token, key, body: { code: 'NOPE-0000' } });
  const second = await t.call('POST', '/orgs/join', { token: p.token, key, body: { code: 'NOPE-0000' } });
  expect([first.status, second.status]).toEqual([404, 404]);
  expect(second.body).toEqual({ code: 'invalid_code', message: 'That organization code is not valid' });
  expect(second.headers['idempotent-replay']).toBe('true');
});

it('refuses the same key for a different request', async () => {
  const p = await newAccount(t);
  const key = randomUUID();
  await t.call('PATCH', '/me', { token: p.token, key, body: { title: 'Engineer' } });
  const other = await t.call('PATCH', '/me', { token: p.token, key, body: { title: 'Manager' } });
  expect([other.status, other.body.code]).toEqual([409, 'conflict']);
  expect((await t.call('GET', '/me', { token: p.token })).body.title).toBe('Engineer');
});

it('scopes keys per user', async () => {
  const a = await newAccount(t);
  const b = await newAccount(t);
  const key = randomUUID();
  await t.call('PATCH', '/me', { token: a.token, key, body: { title: 'Alpha' } });
  const res = await t.call('PATCH', '/me', { token: b.token, key, body: { title: 'Alpha' } });
  expect(res.headers['idempotent-replay']).toBeUndefined();
  expect(res.body.id).toBe(b.id);
});

it('does not store an answer refused before the route ran (a retry after refresh works)', async () => {
  const p = await newAccount(t);
  const key = randomUUID();
  const unauthorized = await t.call('PATCH', '/me', { token: 'expired.token.here', key, body: { title: 'Lead' } });
  expect(unauthorized.status).toBe(401);
  const retried = await t.call('PATCH', '/me', { token: p.token, key, body: { title: 'Lead' } });
  expect([retried.status, retried.body.title]).toEqual([200, 'Lead']);
  expect(retried.headers['idempotent-replay']).toBeUndefined();
});

it('replays signed-out writes too (a lost sign-up answer does not become username_taken)', async () => {
  const username = uniqueName('s');
  const key = randomUUID();
  const body = { username, email: `${username}@example.com`, password: 'password123', name: 'Replay Person' };
  const first = await t.call('POST', '/auth/signup', { key, body });
  const second = await t.call('POST', '/auth/signup', { key, body });
  expect([first.status, second.status]).toEqual([201, 201]);
  expect(second.body.user.id).toBe(first.body.user.id);
  expect(second.headers['idempotent-replay']).toBe('true');
});

it('stores answers encrypted', async () => {
  const p = await newAccount(t);
  await t.call('PATCH', '/me', { token: p.token, body: { title: 'Plaintext-marker' } });
  const rows = await sqlAs('owner', (c) => c.query('select body from account.idempotency_keys where scope = $1', [p.id]));
  expect(rows.rows.length).toBeGreaterThan(0);
  for (const r of rows.rows) expect((r.body as Buffer).toString('latin1')).not.toContain('Plaintext-marker');
});
