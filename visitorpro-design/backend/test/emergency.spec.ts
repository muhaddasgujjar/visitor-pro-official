/** Emergency roll call (B4). */
import { randomUUID } from 'node:crypto';

import { Push } from '../src/alerts/push';
import { freshOrg, sqlAs, startApp, type FreshOrg, type TestApp } from './helpers';

let t: TestApp;

beforeAll(async () => {
  t = await startApp();
});
afterAll(() => t.close());

/** An organization with two visitors on site. */
async function orgWithVisitors(): Promise<{ o: FreshOrg; visits: string[] }> {
  const o = await freshOrg(t);
  await t.call('PATCH', '/settings', { token: o.admin.token, org: o.orgId, body: { requireIdScan: false } });
  const visits: string[] = [];
  for (const name of ['Asad On Site', 'Bina On Site']) {
    const res = await t.call('POST', '/visits', {
      token: o.guard.token, org: o.orgId, body: { visitor: { name, phone: `+92 300 ${Math.floor(1000000 + Math.random() * 8999999)}` }, purpose: 'x', consent: true },
    });
    expect(res.status).toBe(201);
    visits.push(res.body.visit.id);
  }
  return { o, visits };
}

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

it('runs a roll call from start to summary', async () => {
  const { o, visits } = await orgWithVisitors();
  const [guard, staff, admin] = (['guard', 'staff', 'admin'] as const).map((r) => ({ token: o[r].token, org: o.orgId }));
  expect((await t.call('GET', '/emergency', staff)).body).toEqual({ active: false, eventId: null, startedAt: null, startedByName: null, accounted: 0, total: 0 });
  expect((await t.call('GET', '/emergency/roll-call', staff)).status).toBe(404);
  const denied = await t.call('POST', '/emergency/start', staff);
  expect([denied.status, denied.body.code]).toEqual([403, 'forbidden']);

  const phone = `ExponentPushToken[${randomUUID()}]`;
  await t.call('POST', '/devices', { token: o.staff.token, body: { token: phone, platform: 'ios' } });
  const started = await t.call('POST', '/emergency/start', guard);
  expect(started.body).toMatchObject({ startedByName: 'Ghulam Guard', endedAt: null });
  expect(started.body.entries.map((e: { visitId: string; safe: boolean }) => [e.visitId, e.safe]).sort()).toEqual(visits.map((v) => [v, false]).sort());
  // Pressing again returns the same emergency; one alert, pushed to everyone.
  const again = await t.call('POST', '/emergency/start', admin);
  expect(again.body.eventId).toBe(started.body.eventId);
  const alerts = await sqlAs('owner', (c) => c.query("select title from alerts where org_id = $1 and type = 'emergency'", [o.orgId]));
  expect(alerts.rows).toEqual([{ title: 'Emergency mode started' }]);
  expect(t.app.get(Push).outbox.filter((p) => p.token === phone).map((p) => p.data.url)).toEqual(['/emergency']);

  // Marks: the newest by the phone's time wins, so an older offline mark arriving late changes nothing.
  const [a, b] = visits as [string, string];
  await t.call('POST', '/emergency/mark-safe', { ...staff, body: { visitId: a, safe: true, at: minutesAgo(1) } });
  const late = await t.call('POST', '/emergency/mark-safe', { ...guard, body: { visitId: a, safe: false, at: minutesAgo(5), eventId: started.body.eventId } });
  expect(late.body.entries.find((e: { visitId: string }) => e.visitId === a)).toMatchObject({ safe: true, markedByName: 'Saad Staff' });
  const notHere = await t.call('POST', '/emergency/mark-safe', { ...staff, body: { visitId: randomUUID(), safe: true } });
  expect([notHere.status, notHere.body.message]).toEqual([404, 'This person is not on the roll call']);
  expect((await t.call('GET', '/emergency', staff)).body).toMatchObject({ active: true, accounted: 1, total: 2 });

  const help = await t.call('POST', '/emergency/alert-security', staff);
  expect(help.body).toEqual({ unread: 1 });
  // "Security alerted" goes to roles that can start an emergency, not to staff.
  const staffAlerts = (await t.call('GET', '/alerts', staff)).body.items.map((x: { title: string }) => x.title);
  expect(staffAlerts).not.toContain('Security alerted');
  expect((await t.call('GET', '/alerts', guard)).body.items.map((x: { title: string }) => x.title)).toContain('Security alerted');

  const guardEnd = await t.call('POST', '/emergency/end', guard);
  expect(guardEnd.status).toBe(403);
  const end = await t.call('POST', '/emergency/end', admin);
  expect(end.body).toMatchObject({ endedByName: 'Ayesha Admin', accounted: 1, total: 2, notAccounted: [{ visitId: b, safe: false }] });
  expect(end.body.durationMinutes).toBeGreaterThanOrEqual(0);

  // After the end: a queued mark is refused, nothing is in progress.
  const queued = await t.call('POST', '/emergency/mark-safe', { ...staff, body: { visitId: b, safe: true, eventId: started.body.eventId } });
  expect([queued.status, queued.body.code]).toEqual([409, 'emergency_ended']);
  expect((await t.call('POST', '/emergency/mark-safe', { ...staff, body: { visitId: b, safe: true } })).status).toBe(404);
  expect((await t.call('POST', '/emergency/alert-security', staff)).status).toBe(404);
  expect((await t.call('POST', '/emergency/end', admin)).status).toBe(404);
  expect((await t.call('GET', '/emergency', staff)).body.active).toBe(false);

  const audit = await sqlAs('owner', (c) => c.query("select action from audit_log where org_id = $1 and action like 'emergency.%' order by at", [o.orgId]));
  expect(audit.rows.map((r) => r.action)).toEqual(['emergency.start', 'emergency.alert_security', 'emergency.end']);
});

it('two guards starting at once start one emergency', async () => {
  const { o } = await orgWithVisitors();
  const both = await Promise.all([o.guard, o.admin].map((p) => t.call('POST', '/emergency/start', { token: p.token, org: o.orgId })));
  expect(both.map((r) => r.status)).toEqual([200, 200]);
  expect(both[0]!.body.eventId).toBe(both[1]!.body.eventId);
  const events = await sqlAs('owner', (c) => c.query('select count(*)::int as n from emergency_events where org_id = $1', [o.orgId]));
  expect(events.rows[0].n).toBe(1);
});

it('another organization sees nothing of the emergency', async () => {
  const { o, visits } = await orgWithVisitors();
  const started = await t.call('POST', '/emergency/start', { token: o.guard.token, org: o.orgId });
  const other = await freshOrg(t);
  expect((await t.call('GET', '/emergency', { token: other.admin.token, org: other.orgId })).body.active).toBe(false);
  const mark = await t.call('POST', '/emergency/mark-safe', { token: other.admin.token, org: other.orgId, body: { visitId: visits[0], safe: true, eventId: started.body.eventId } });
  expect(mark.status).toBe(404);
});
