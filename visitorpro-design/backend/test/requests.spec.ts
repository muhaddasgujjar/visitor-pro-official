/** Visitor requests (B4): the pending list and the host's decision. */
import { randomUUID } from 'node:crypto';

import { Push } from '../src/alerts/push';
import { Messenger } from '../src/passes/messenger';
import { SEED, freshOrg, sqlAs, startApp, type FreshOrg, type TestApp } from './helpers';

let t: TestApp;
const crescent = SEED.orgs.crescent;

beforeAll(async () => {
  t = await startApp();
});
afterAll(() => t.close());

/** A pending request in an organization (requests come from the visitor link, not this API). */
async function request(o: FreshOrg, extra: { hostId?: string | null; inHours?: number; name?: string } = {}) {
  const id = randomUUID();
  const phone = `+92 300 ${Math.floor(1000000 + Math.random() * 8999999)}`;
  const name = extra.name ?? `Caller ${id.slice(0, 6)}`;
  await sqlAs('owner', (c) =>
    c.query(
      `insert into requests (id, org_id, site_id, host_id, host_name, visitor_name, phone, company, purpose, expected_at)
       values ($1, $2, $3, $4, 'Front desk', $5, $6, 'Acme', 'Meeting', now() + make_interval(hours => $7))`,
      [id, o.orgId, o.siteId, extra.hostId === undefined ? o.staff.id : extra.hostId, name, phone, extra.inHours ?? 2],
    ),
  );
  return { id, phone, name };
}

it('lists the seeded pending requests soonest first, for roles that decide', async () => {
  const hamza = (await t.signIn('hamza.ali')).tokens.accessToken;
  const res = await t.call('GET', '/requests', { token: hamza, org: crescent });
  expect(res.status).toBe(200);
  const seeded = res.body.items.filter((r: { id: string }) => Object.values(SEED.requests).includes(r.id as never));
  expect(seeded.map((r: { visitorName: string; hostName: string }) => [r.visitorName, r.hostName])).toEqual([
    ['Nadia Iqbal', 'Hamza Ali'],
    ['Tariq Mehmood', 'Store office'],
    ['Farhan Qadir', 'Maryam Noor'],
  ]);
  const guard = (await t.signIn('imran.shah')).tokens.accessToken;
  const denied = await t.call('GET', '/requests', { token: guard, org: crescent });
  expect([denied.status, denied.body.code]).toEqual([403, 'forbidden']);
});

it('approving books the visit, issues the pass, tells the visitor and pushes to the gate', async () => {
  const o = await freshOrg(t);
  const r = await request(o);
  const guardPhone = `ExponentPushToken[${randomUUID()}]`;
  await t.call('POST', '/devices', { token: o.guard.token, body: { token: guardPhone, platform: 'android' } });

  const res = await t.call('POST', `/requests/${r.id}/decision`, { token: o.admin.token, org: o.orgId, body: { decision: 'approve' } });
  expect(res.status).toBe(200);
  expect(res.body).toMatchObject({ status: 'approved', decidedByName: 'Ayesha Admin', reason: null, passNumber: expect.stringMatching(/^VP-\d{4}$/), hostName: 'Saad Staff' });
  const visit = await t.call('GET', `/visits/${res.body.visitId}`, { token: o.guard.token, org: o.orgId });
  expect(visit.body).toMatchObject({ status: 'expected', hostId: o.staff.id, passNumber: res.body.passNumber, pass: { status: 'active' } });

  // The visitor got the pass by WhatsApp with a one-time code that works at the gate.
  const msg = t.app.get(Messenger).outbox.filter((m) => m.to === r.phone).at(-1)!;
  expect(msg.channel).toBe('whatsapp');
  const code = /code (\d{6})/.exec(msg.text)![1]!;
  const lookup = await t.call('POST', '/passes/lookup-code', { token: o.guard.token, org: o.orgId, body: { code, siteId: null } });
  expect(lookup.body).toMatchObject({ result: 'valid', action: 'check_in', visit: { id: res.body.visitId } });

  const push = t.app.get(Push).outbox.filter((p) => p.token === guardPhone);
  expect(push).toEqual([expect.objectContaining({ title: `Request approved: ${r.name}`, data: { url: `/visit/${res.body.visitId}`, orgId: o.orgId, type: 'request_decided' } })]);
  const audit = await sqlAs('owner', (c) => c.query("select type, summary from audit_log where org_id = $1 and action = 'request.approve'", [o.orgId]));
  expect(audit.rows).toEqual([{ type: 'passes', summary: `Ayesha approved the visit of ${r.name}` }]);

  // It leaves the pending list and cannot be decided again.
  expect((await t.call('GET', '/requests', { token: o.staff.token, org: o.orgId })).body.items).toEqual([]);
  const again = await t.call('POST', `/requests/${r.id}/decision`, { token: o.staff.token, org: o.orgId, body: { decision: 'decline', reason: 'Late' } });
  expect([again.status, again.body.code]).toEqual([409, 'conflict']);
});

it('declining needs a reason, tells the visitor why, and books nothing', async () => {
  const o = await freshOrg(t);
  const r = await request(o, { hostId: null });
  const bad = await t.call('POST', `/requests/${r.id}/decision`, { token: o.staff.token, org: o.orgId, body: { decision: 'maybe' } });
  expect([bad.status, bad.body.message]).toEqual([400, 'Decision must be approve or decline']);
  const noReason = await t.call('POST', `/requests/${r.id}/decision`, { token: o.staff.token, org: o.orgId, body: { decision: 'decline', reason: '  ' } });
  expect([noReason.status, noReason.body.message]).toEqual([400, 'Give a reason for declining']);

  const res = await t.call('POST', `/requests/${r.id}/decision`, { token: o.staff.token, org: o.orgId, body: { decision: 'decline', reason: 'Fully booked' } });
  expect(res.body).toMatchObject({ status: 'declined', reason: 'Fully booked', visitId: null, passNumber: null, hostName: 'Front desk', decidedByName: 'Saad Staff' });
  expect(t.app.get(Messenger).outbox.filter((m) => m.to === r.phone).at(-1)!.text).toContain('was declined: Fully booked');
  const visits = await sqlAs('owner', (c) => c.query('select count(*)::int as n from visits where org_id = $1', [o.orgId]));
  expect(visits.rows[0].n).toBe(0);
});

it('two hosts deciding at once: one wins, the other is told it was decided', async () => {
  const o = await freshOrg(t);
  const r = await request(o);
  const both = await Promise.all([o.admin, o.staff].map((p) => t.call('POST', `/requests/${r.id}/decision`, { token: p.token, org: o.orgId, body: { decision: 'approve' } })));
  expect(both.map((x) => x.status).sort()).toEqual([200, 409]);
  const visits = await sqlAs('owner', (c) => c.query('select count(*)::int as n from visits where org_id = $1', [o.orgId]));
  expect(visits.rows[0].n).toBe(1);
});

it('another organization cannot see or decide a request', async () => {
  const o = await freshOrg(t);
  const r = await request(o);
  const other = await freshOrg(t);
  const res = await t.call('POST', `/requests/${r.id}/decision`, { token: other.admin.token, org: other.orgId, body: { decision: 'approve' } });
  expect([res.status, res.body.code]).toEqual([404, 'not_found']);
  expect((await t.call('GET', '/requests', { token: other.admin.token, org: other.orgId })).body.items).toEqual([]);
  const junk = await t.call('POST', '/requests/nope/decision', { token: o.admin.token, org: o.orgId, body: { decision: 'approve' } });
  expect(junk.status).toBe(404);
});
