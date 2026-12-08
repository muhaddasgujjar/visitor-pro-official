/** Alerts, push devices and push targets (B4). */
import { randomUUID } from 'node:crypto';

import { Push } from '../src/alerts/push';
import { SEED, asTenant, freshOrg, sqlAs, startApp, type FreshOrg, type TestApp } from './helpers';

let t: TestApp;
let push: Push;

beforeAll(async () => {
  t = await startApp();
  push = t.app.get(Push);
});
afterAll(() => t.close());

/** Two alerts: one for everyone, one only for roles that decide requests. */
async function twoAlerts(o: FreshOrg) {
  await sqlAs('owner', (c) =>
    c.query(
      `insert into alerts (org_id, type, target_type, target_id, title, body, audience, at) values
         ($1, 'overstay', 'visit', null, 'For everyone', 'b', null, now() - interval '2 minutes'),
         ($1, 'request', 'requests', null, 'For hosts', 'b', 'request.decide', now() - interval '1 minute')`,
      [o.orgId],
    ),
  );
}

const pushToken = () => `ExponentPushToken[${randomUUID()}]`;

describe('alerts', () => {
  it('shows the seeded alerts by role', async () => {
    const guard = await t.call('GET', '/alerts', { token: (await t.signIn('imran.shah')).tokens.accessToken, org: SEED.orgs.crescent, query: { limit: '100' } });
    const titles = guard.body.items.map((a: { title: string }) => a.title);
    expect(titles).toContain('Bilal Ahmed overstayed');
    expect(titles).not.toContain('3 visitor requests');
    const host = await t.call('GET', '/alerts', { token: (await t.signIn('hamza.ali')).tokens.accessToken, org: SEED.orgs.crescent, query: { limit: '100' } });
    const request = host.body.items.find((a: { title: string }) => a.title === '3 visitor requests');
    expect(request).toMatchObject({ type: 'request', targetId: '', target: { type: 'requests', id: null } });
  });

  it('keeps read state per member, newest first, with unread filter and read-all', async () => {
    const o = await freshOrg(t);
    await twoAlerts(o);
    const staff = { token: o.staff.token, org: o.orgId };
    const list = await t.call('GET', '/alerts', staff);
    expect(list.body.items.map((a: { title: string; readAt: null }) => [a.title, a.readAt])).toEqual([['For hosts', null], ['For everyone', null]]);
    expect((await t.call('GET', '/alerts/count', staff)).body).toEqual({ unread: 2 });
    expect((await t.call('GET', '/alerts/count', { token: o.guard.token, org: o.orgId })).body).toEqual({ unread: 1 });

    const read = await t.call('POST', `/alerts/${list.body.items[1].id}/read`, staff);
    expect(read.body.readAt).not.toBeNull();
    const again = await t.call('POST', `/alerts/${list.body.items[1].id}/read`, staff);
    expect(again.body.readAt).toBe(read.body.readAt);
    expect((await t.call('GET', '/alerts', { ...staff, query: { unread: 'true' } })).body.items.map((a: { title: string }) => a.title)).toEqual(['For hosts']);
    // Another member's state is their own.
    expect((await t.call('GET', '/alerts/count', { token: o.admin.token, org: o.orgId })).body).toEqual({ unread: 2 });

    expect((await t.call('POST', '/alerts/read-all', staff)).body).toEqual({ unread: 0 });
    expect((await t.call('GET', '/alerts/count', staff)).body).toEqual({ unread: 0 });
    const bad = await t.call('GET', '/alerts', { ...staff, query: { unread: 'yes' } });
    expect(bad.status).toBe(400);
  });

  it('an alert outside the role or the organization is not found', async () => {
    const o = await freshOrg(t);
    await twoAlerts(o);
    const forHosts = (await t.call('GET', '/alerts', { token: o.staff.token, org: o.orgId })).body.items[0];
    const guard = await t.call('POST', `/alerts/${forHosts.id}/read`, { token: o.guard.token, org: o.orgId });
    expect([guard.status, guard.body.code]).toEqual([404, 'not_found']);
    const other = await freshOrg(t);
    const cross = await t.call('POST', `/alerts/${forHosts.id}/read`, { token: other.admin.token, org: other.orgId });
    expect(cross.status).toBe(404);
    expect((await t.call('GET', '/alerts', { token: other.admin.token, org: other.orgId })).body.items).toEqual([]);
    // read-all marks only what the role sees.
    await t.call('POST', '/alerts/read-all', { token: o.guard.token, org: o.orgId });
    const reads = await sqlAs('owner', (c) => c.query('select count(*)::int as n from alert_reads where user_id = $1', [o.guard.id]));
    expect(reads.rows[0].n).toBe(1);
  });
});

describe('devices and push', () => {
  it('registers a token for one account at a time; removes only your own', async () => {
    const o = await freshOrg(t);
    const token = pushToken();
    expect((await t.call('POST', '/devices', { token: o.staff.token, body: { token, platform: 'ios' } })).status).toBe(204);
    // The phone changes hands: the token moves.
    expect((await t.call('POST', '/devices', { token: o.guard.token, body: { token, platform: 'ios' } })).status).toBe(204);
    const owner = await sqlAs('owner', (c) => c.query('select user_id from account.devices where token = $1', [token]));
    expect(owner.rows).toEqual([{ user_id: o.guard.id }]);
    // The staff member cannot remove the guard's token.
    expect((await t.call('DELETE', `/devices/${encodeURIComponent(token)}`, { token: o.staff.token })).status).toBe(204);
    expect((await sqlAs('owner', (c) => c.query('select 1 from account.devices where token = $1', [token]))).rowCount).toBe(1);
    await t.call('DELETE', `/devices/${encodeURIComponent(token)}`, { token: o.guard.token });
    expect((await sqlAs('owner', (c) => c.query('select 1 from account.devices where token = $1', [token]))).rowCount).toBe(0);

    const bad = await t.call('POST', '/devices', { token: o.guard.token, body: { token, platform: 'nokia' } });
    expect([bad.status, bad.body.message]).toEqual([400, 'Send the push token and platform']);
  });

  it('pushes an alert to the phones of the members it is for', async () => {
    const o = await freshOrg(t);
    const [staffPhone, guardPhone] = [pushToken(), pushToken()];
    await t.call('POST', '/devices', { token: o.staff.token, body: { token: staffPhone, platform: 'android' } });
    await t.call('POST', '/devices', { token: o.guard.token, body: { token: guardPhone, platform: 'ios' } });
    // A watchlist match at registration: only roles that may override are told.
    await t.call('POST', '/watchlist', { token: o.admin.token, org: o.orgId, body: { name: 'Pushed Person', reason: 'banned' } });
    await t.call('PATCH', '/settings', { token: o.admin.token, org: o.orgId, body: { requireIdScan: false } });
    const hit = await t.call('POST', '/visits', {
      token: o.staff.token, org: o.orgId, body: { visitor: { name: 'Pushed Person', phone: '+92 300 1234567' }, purpose: 'x', consent: true },
    });
    expect(hit.body.code).toBe('watchlist_match');
    const sent = (tok: string) => push.outbox.filter((p) => p.token === tok).map((p) => p.title);
    expect(sent(guardPhone)).toEqual(['Watchlist match: Pushed Person']);
    expect(sent(staffPhone)).toEqual([]);
    const pushed = push.outbox.find((p) => p.token === guardPhone)!;
    expect(pushed.data).toMatchObject({ url: '/watchlist', orgId: o.orgId, type: 'watchlist', alertId: expect.any(String) });
  });

  it('row-level security: no reading other accounts’ tokens; push targets only for members', async () => {
    const o = await freshOrg(t);
    const token = pushToken();
    await t.call('POST', '/devices', { token: o.guard.token, body: { token, platform: 'ios' } });
    await asTenant({ userId: o.staff.id, orgId: o.orgId }, async (c) => {
      expect((await c.query('select token from account.devices')).rows).toEqual([]);
      // A member of the organization gets its push targets through the narrow function.
      const targets = await c.query('select token from account.org_push_targets(null)');
      expect(targets.rows.map((r) => r.token)).toContain(token);
    });
    const outsider = await freshOrg(t);
    await asTenant({ userId: outsider.admin.id, orgId: o.orgId }, async (c) => {
      expect((await c.query('select token from account.org_push_targets(null)')).rows).toEqual([]);
    });
  });
});
