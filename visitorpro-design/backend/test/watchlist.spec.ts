/** Watchlist (B4): add and remove with a reason; ID numbers encrypted, matched by keyed hash, shown masked. */
import { SEED_IDS } from '../scripts/seed';
import { SEED, freshOrg, sqlAs, startApp, type TestApp } from './helpers';

let t: TestApp;

beforeAll(async () => {
  t = await startApp();
});
afterAll(() => t.close());

it('lists the seeded entries, masked, for admins only', async () => {
  const sara = (await t.signIn('sara.qureshi')).tokens.accessToken;
  const res = await t.call('GET', '/watchlist', { token: sara, org: SEED.orgs.crescent, query: { limit: '100' } });
  const seeded = res.body.items.filter((w: { createdByName: string }) => w.createdByName === 'Sara Qureshi');
  expect(seeded.map((w: { name: string | null; idNumberMasked: string | null; reason: string }) => [w.name, w.idNumberMasked, w.reason])).toEqual(
    expect.arrayContaining([
      ['Kashif M.', null, 'Banned by management'],
      [null, '·····-·······-5521', 'Failed ID check'],
    ]),
  );
  expect(JSON.stringify(res.body)).not.toContain(SEED_IDS.watchlisted);
  const staff = await t.call('GET', '/watchlist', { token: (await t.signIn('hamza.ali')).tokens.accessToken, org: SEED.orgs.crescent });
  expect([staff.status, staff.body.code]).toEqual([403, 'forbidden']);
});

it('adds by ID number: stored encrypted, matched at registration, never shown or logged in full', async () => {
  const o = await freshOrg(t);
  const admin = { token: o.admin.token, org: o.orgId };
  const idNumber = '35202-4455667-3';
  const res = await t.call('POST', '/watchlist', { ...admin, body: { idNumber, reason: 'safety' } });
  expect(res.status).toBe(201);
  expect(res.body).toMatchObject({ name: null, idNumberMasked: '·····-·······-6673', reasonCode: 'safety', reason: 'Safety incident', note: null, createdBy: o.admin.id, createdByName: 'Ayesha Admin' });
  const row = await sqlAs('owner', (c) => c.query('select id_number_cipher, id_hash from watchlist where id = $1', [res.body.id]));
  expect(row.rows[0].id_number_cipher.toString('utf8')).not.toContain('4455667');
  expect(row.rows[0].id_hash).toMatch(/^[0-9a-f]{64}$/);

  // The same number, typed without dashes, matches at the gate's pre-check.
  const check = await t.call('POST', '/visits/check', { token: o.guard.token, org: o.orgId, body: { name: 'Anyone', phone: '1', idNumber: '3520244556673' } });
  expect(check.body.watchlist).toEqual({ reason: 'Safety incident' });

  const audit = await sqlAs('owner', (c) => c.query("select type, summary from audit_log where org_id = $1 and action = 'watchlist.add'", [o.orgId]));
  expect(audit.rows).toEqual([{ type: 'admin', summary: 'Ayesha added ·····-·······-6673 to the watchlist: Safety incident' }]);
  expect(JSON.stringify(audit.rows)).not.toContain('4455667');
});

it('refuses bad entries with the mock messages; "other" needs a note', async () => {
  const o = await freshOrg(t);
  const admin = { token: o.admin.token, org: o.orgId };
  for (const [body, code, message] of [
    [{ reason: 'banned' }, 'validation', 'Add a name or an ID number'],
    [{ name: 'A', reason: 'banned' }, 'validation', 'Enter the full name'],
    [{ idNumber: '12', reason: 'banned' }, 'validation', 'Enter the ID number as shown on the card'],
    [{ name: 'Some One', reason: 'rude' }, 'validation', 'Pick a reason'],
    [{ name: 'Some One', reason: 'other' }, 'note_required', 'Say why this person is on the watchlist'],
  ] as const) {
    const res = await t.call('POST', '/watchlist', { ...admin, body });
    expect([res.status, res.body.code, res.body.message]).toEqual([400, code, message]);
  }
  const other = await t.call('POST', '/watchlist', { ...admin, body: { name: 'Some One', reason: 'other', note: 'Threatened staff' } });
  expect(other.body.reason).toBe('Threatened staff');
});

it('removes an entry, keeps the audit trail; another organization cannot', async () => {
  const o = await freshOrg(t);
  const admin = { token: o.admin.token, org: o.orgId };
  const entry = (await t.call('POST', '/watchlist', { ...admin, body: { name: 'Removed Person', reason: 'banned' } })).body;
  const other = await freshOrg(t);
  const cross = await t.call('DELETE', `/watchlist/${entry.id}`, { token: other.admin.token, org: other.orgId });
  expect([cross.status, cross.body.code]).toEqual([404, 'not_found']);

  expect((await t.call('DELETE', `/watchlist/${entry.id}`, admin)).status).toBe(204);
  expect((await t.call('GET', '/watchlist', admin)).body.items).toEqual([]);
  expect((await t.call('DELETE', `/watchlist/${entry.id}`, admin)).status).toBe(404);
  const audit = await sqlAs('owner', (c) => c.query("select summary from audit_log where org_id = $1 and action = 'watchlist.remove'", [o.orgId]));
  expect(audit.rows).toEqual([{ summary: 'Ayesha removed Removed Person from the watchlist' }]);
  const guard = await t.call('POST', '/watchlist', { token: o.guard.token, org: o.orgId, body: { name: 'X Y', reason: 'banned' } });
  expect(guard.status).toBe(403);
});
