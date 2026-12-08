/** Reports (B6): totals, the period before, the traffic chart and the PDF export. */
import { randomUUID } from 'node:crypto';

import { freshOrg, sqlAs, startApp, type FreshOrg, type TestApp } from './helpers';

let t: TestApp;
const TZ = process.env.APP_TIMEZONE ?? 'Asia/Karachi';

beforeAll(async () => {
  t = await startApp();
});
afterAll(() => t.close());

const as = (o: FreshOrg, role: 'admin' | 'staff' | 'guard') => ({ token: o[role].token, org: o.orgId });

/** Local midnight today in APP_TIMEZONE, as SQL. */
const DAY0 = `(date_trunc('day', now() at time zone '${TZ}') at time zone '${TZ}')`;

/**
 * Today: two check-ins a minute ago (one already left) and a pending request.
 * Yesterday at 10:00: one visit in and out, and a pending request.
 */
async function orgWithTraffic(): Promise<FreshOrg> {
  const o = await freshOrg(t);
  await t.call('PATCH', '/settings', { ...as(o, 'admin'), body: { requireIdScan: false } });
  const ids: string[] = [];
  for (const name of ['Today One', 'Today Two', 'Yesterday Visitor']) {
    const res = await t.call('POST', '/visits', { ...as(o, 'guard'), body: { visitor: { name, phone: `+92 300 ${Math.floor(1000000 + Math.random() * 8999999)}` }, purpose: 'x', consent: true } });
    expect(res.status).toBe(201);
    ids.push(res.body.visit.id);
  }
  await sqlAs('owner', async (c) => {
    await c.query(`update visits set in_at = now() - interval '1 minute' where id = $1`, [ids[0]]);
    await c.query(`update visits set status = 'left', in_at = now() - interval '2 minutes', out_at = now() - interval '1 minute' where id = $1`, [ids[1]]);
    await c.query(`update visits set status = 'left', in_at = ${DAY0} - interval '14 hours', out_at = ${DAY0} - interval '13 hours' where id = $1`, [ids[2]]);
    for (const when of ['now()', `${DAY0} - interval '12 hours'`]) {
      await c.query(
        `insert into requests (id, org_id, site_id, host_id, visitor_name, phone, purpose, expected_at, requested_at)
         values ($1, $2, $3, $4, 'Caller', '+92 300 7770001', 'Demo', now() + interval '1 day', ${when})`,
        [randomUUID(), o.orgId, o.siteId, o.staff.id],
      );
    }
  });
  return o;
}

it('only admins see reports', async () => {
  const o = await freshOrg(t);
  for (const role of ['staff', 'guard'] as const) {
    expect((await t.call('GET', '/reports', { ...as(o, role), query: { range: 'daily' } })).status).toBe(403);
    expect((await t.call('GET', '/reports/export', { ...as(o, role), query: { range: 'daily' } })).status).toBe(403);
  }
});

it('daily: today so far against the whole of yesterday, by two-hour bars', async () => {
  const o = await orgWithTraffic();
  const res = await t.call('GET', '/reports', { ...as(o, 'admin'), query: { range: 'daily' } });
  expect(res.body.totals).toEqual({ visitors: 2, checkedIn: 2, checkedOut: 1, pending: 1 });
  expect(res.body.previous).toEqual({ visitors: 1, checkedIn: 1, checkedOut: 1, pending: 1 });
  expect(res.body.traffic.map((b: { label: string }) => b.label)).toEqual(['8a', '10a', '12p', '2p', '4p', '6p', '8p', '10p']);
  // Today's two check-ins sit in the bar of the current local hour (none before 8 AM is charted).
  const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', hourCycle: 'h23' }).format(new Date(Date.now() - 2 * 60_000)));
  const counts = res.body.traffic.map((b: { count: number }) => b.count);
  expect(counts).toEqual(counts.map((_: number, i: number) => (hour >= 8 && Math.floor((hour - 8) / 2) === i ? 2 : 0)));
  expect(Date.parse(res.body.to)).toBeLessThanOrEqual(Date.now());
});

it('weekly: seven daily bars ending today; monthly: five bars of six days', async () => {
  const o = await orgWithTraffic();
  const weekly = (await t.call('GET', '/reports', { ...as(o, 'admin'), query: { range: 'weekly' } })).body;
  expect(weekly.totals).toEqual({ visitors: 3, checkedIn: 3, checkedOut: 2, pending: 2 });
  expect(weekly.previous).toEqual({ visitors: 0, checkedIn: 0, checkedOut: 0, pending: 0 });
  expect(weekly.traffic.map((b: { count: number }) => b.count)).toEqual([0, 0, 0, 0, 0, 1, 2]);
  const today = new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short' }).format(new Date());
  expect(weekly.traffic[6].label).toBe(today);
  expect((Date.parse(weekly.to) - Date.parse(weekly.from)) / 86_400_000).toBe(7);

  const monthly = (await t.call('GET', '/reports', { ...as(o, 'admin'), query: { range: 'monthly' } })).body;
  expect(monthly.traffic).toHaveLength(5);
  expect(monthly.traffic[4].count).toBe(3);
  expect(monthly.traffic[0].label).toMatch(/^\d{1,2} [A-Z][a-z]{2}$/);
  expect((Date.parse(monthly.to) - Date.parse(monthly.from)) / 86_400_000).toBe(30);
  // An unknown range reads as daily, as in the mock.
  expect((await t.call('GET', '/reports', { ...as(o, 'admin'), query: { range: 'yearly' } })).body.range).toBe('daily');
});

it('counts only its own organization', async () => {
  await orgWithTraffic();
  const empty = await freshOrg(t);
  const res = await t.call('GET', '/reports', { ...as(empty, 'admin'), query: { range: 'monthly' } });
  expect(res.body.totals).toEqual({ visitors: 0, checkedIn: 0, checkedOut: 0, pending: 0 });
});

it('exports a PDF behind a short-lived signed URL', async () => {
  const o = await orgWithTraffic();
  const res = await t.call('GET', '/reports/export', { ...as(o, 'admin'), query: { range: 'weekly' } });
  expect(res.body.expiresIn).toBe(60);
  expect(res.body.url).toContain(`/${o.orgId}/reports/weekly-`);
  const file = await fetch(res.body.url);
  expect(file.status).toBe(200);
  expect(file.headers.get('content-type')).toBe('application/pdf');
  const bytes = Buffer.from(await file.arrayBuffer());
  expect(bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-');
  // Without the signature the store refuses.
  expect((await fetch(res.body.url.split('?')[0])).status).toBe(403);
});
