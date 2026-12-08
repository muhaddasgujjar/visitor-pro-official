/** The visits export and the list's date window (W2, the web console's visitors table). */
import { freshOrg, startApp, type FreshOrg, type TestApp } from './helpers';

let t: TestApp;
beforeAll(async () => {
  t = await startApp();
});
afterAll(() => t.close());

const as = (o: FreshOrg, role: 'admin' | 'staff' | 'guard') => ({ token: o[role].token, org: o.orgId });
const HOUR = 3_600_000;
const at = (ms: number) => new Date(Date.now() + ms).toISOString();

/** Three invites: in an hour, in two days and in five days; the second has a formula for a name. */
async function orgWithVisits(): Promise<FreshOrg> {
  const o = await freshOrg(t);
  const invites = [
    { name: 'Soon Guest', expectedAt: at(HOUR) },
    { name: '=HYPERLINK("x")', expectedAt: at(48 * HOUR) },
    { name: 'Later Guest', expectedAt: at(120 * HOUR) },
  ];
  for (const i of invites) {
    const res = await t.call('POST', '/invites', { ...as(o, 'admin'), body: { ...i, phone: '0300 1234567', company: 'Acme', purpose: 'Meeting', channel: 'sms' } });
    expect(res.status).toBe(201);
  }
  return o;
}

it('lists and counts only visits inside the window', async () => {
  const o = await orgWithVisits();
  const window = { from: at(24 * HOUR), to: at(72 * HOUR) };
  const list = await t.call('GET', '/visits', { ...as(o, 'staff'), query: window });
  expect(list.body.items.map((v: { visitor: { name: string } }) => v.visitor.name)).toEqual(['=HYPERLINK("x")']);
  const counts = await t.call('GET', '/visits/counts', { ...as(o, 'staff'), query: { from: at(24 * HOUR) } });
  expect(counts.body).toMatchObject({ all: 2, expected: 2 });
  const bad = await t.call('GET', '/visits', { ...as(o, 'staff'), query: { from: 'yesterday' } });
  expect([bad.status, bad.body.code]).toEqual([400, 'validation']);
  const backwards = await t.call('GET', '/visits', { ...as(o, 'staff'), query: { from: at(HOUR), to: at(-HOUR) } });
  expect(backwards.status).toBe(400);
});

it('exports CSV with the filters, defuses formulas and writes an audit entry', async () => {
  const o = await orgWithVisits();
  const res = await t.call('GET', '/visits/export', { ...as(o, 'admin'), query: { status: 'expected', q: 'guest' } });
  expect(res.status).toBe(200);
  expect(res.headers['content-type']).toBe('text/csv; charset=utf-8');
  expect(res.headers['content-disposition']).toMatch(/^attachment; filename="visits-\d{4}-\d{2}-\d{2}\.csv"$/);
  const lines = res.text.split('\n');
  expect(lines[0]).toBe('visitor,company,phone,host,purpose,status,expected_at,in_at,out_at,pass_number,site');
  expect(lines.slice(1).map((l) => l.split(',')[0])).toEqual(['"Later Guest"', '"Soon Guest"']);
  expect(lines[1]).toContain('"Ayesha Admin","Meeting","expected"');
  expect(lines[1]).toContain('"Front Desk"');

  const all = (await t.call('GET', '/visits/export', as(o, 'admin'))).text;
  expect(all).toContain(`"'=HYPERLINK(""x"")"`);
  expect(all.split('\n')).toHaveLength(4);

  const audit = (await t.call('GET', '/audit', { ...as(o, 'admin'), query: { type: 'admin' } })).body.items;
  expect(audit[0]).toMatchObject({ action: 'visits.export', actorName: 'Ayesha Admin', summary: 'Ayesha exported 3 visits' });
  expect(audit[1].summary).toBe('Ayesha exported 2 visits (expected, with a search)');
  // The search text itself is never written to the log.
  expect(JSON.stringify(audit)).not.toContain('guest');
});

it('is for admins only and never crosses organizations', async () => {
  const o = await orgWithVisits();
  for (const role of ['staff', 'guard'] as const) expect((await t.call('GET', '/visits/export', as(o, role))).status).toBe(403);
  const other = await freshOrg(t);
  expect((await t.call('GET', '/visits/export', as(other, 'admin'))).text.split('\n')).toHaveLength(1);
});
