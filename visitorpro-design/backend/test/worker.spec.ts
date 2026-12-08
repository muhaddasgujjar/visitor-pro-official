/** B7: the outbox and its worker, the scheduled sweeps and the live WebSocket. */
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';

import { Client } from 'pg';
import { WebSocket } from 'ws';

import { MemoryTransport, TRANSPORT } from '../src/delivery/transport';
import { StorageService } from '../src/files/storage.service';
import { LiveGateway } from '../src/live/live.gateway';
import { backoffSeconds } from '../src/worker/outbox.worker';
import { OUTBOX_QUEUE, schedules } from '../src/worker/scheduler';
import { Sweeps } from '../src/worker/sweeps';
import { asTenant, expectPgError, freshOrg, sqlAs, startApp, type FreshOrg, type TestApp } from './helpers';

let t: TestApp;
let port: number;
beforeAll(async () => {
  t = await startApp();
  await t.app.listen(0, '127.0.0.1');
  port = (t.app.getHttpServer().address() as AddressInfo).port;
});
afterAll(() => t.close());

type Who = { token: string; org: string };
const as = (o: FreshOrg, role: 'admin' | 'staff' | 'guard'): Who => ({ token: o[role].token, org: o.orgId });
const phone = () => `+92 300 ${Math.floor(1000000 + Math.random() * 8999990)}`;
const transport = () => t.worker.get(TRANSPORT) as MemoryTransport;
const sweeps = () => t.worker.get(Sweeps);

async function relaxedOrg(): Promise<FreshOrg> {
  const o = await freshOrg(t);
  await t.call('PATCH', '/settings', { ...as(o, 'admin'), body: { requireIdScan: false } });
  return o;
}

async function walkIn(o: FreshOrg) {
  const res = await t.call('POST', '/visits', {
    ...as(o, 'guard'), body: { visitor: { name: `Walk In ${randomUUID().slice(0, 6)}`, phone: phone() }, purpose: 'Meeting', consent: true },
  });
  expect(res.status).toBe(201);
  return res.body.visit as { id: string };
}

async function invite(o: FreshOrg, extra: Record<string, unknown> = {}) {
  const res = await t.call('POST', '/invites', {
    ...as(o, 'admin'),
    body: { name: `Guest ${randomUUID().slice(0, 6)}`, phone: phone(), purpose: 'Meeting', expectedAt: new Date(Date.now() + 1800_000).toISOString(), channel: 'sms', ...extra },
  });
  expect(res.status).toBe(201);
  return res.body as { visit: { id: string }; pass: { id: string; number: string }; deliveredVia: string };
}

const outboxOf = (orgId: string) =>
  sqlAs('owner', (c) => c.query('select kind, channel, recipient, attempts, last_error, failed_at, next_at from outbox where org_id = $1 order by created_at', [orgId]));

describe('the outbox', () => {
  it('the app role only adds rows of its own organization and never reads them back', async () => {
    const o = await freshOrg(t);
    const other = await freshOrg(t);
    await asTenant({ userId: o.admin.id, orgId: o.orgId }, async (c) => {
      await c.query("insert into outbox (org_id, kind, channel, data) values ($1, 'event', 'onsite.count', '{}')", [o.orgId]);
      await expectPgError(c.query('select * from outbox'), '42501');
    });
    await asTenant({ userId: o.admin.id, orgId: o.orgId }, (c) =>
      expectPgError(c.query("insert into outbox (org_id, kind, channel, data) values ($1, 'event', 'onsite.count', '{}')", [other.orgId]), '42501'),
    );
  });

  it('the worker role reads no tenant table on its own, and only its organization after switching', async () => {
    const o = await relaxedOrg();
    await walkIn(o);
    const worker = new Client({ connectionString: process.env.DATABASE_WORKER_URL });
    await worker.connect();
    try {
      await expectPgError(worker.query('select * from visits limit 1'), '42501');
      await expectPgError(worker.query('select * from account.devices limit 1'), '42501');
      await worker.query('begin');
      await worker.query('set local role vp_app');
      expect((await worker.query('select count(*)::int as n from visits')).rows[0].n).toBe(0);
      await worker.query("select set_config('app.org_id', $1, true)", [o.orgId]);
      const visible = await worker.query('select distinct org_id from visits');
      expect(visible.rows).toEqual([{ org_id: o.orgId }]);
      await worker.query('rollback');
    } finally {
      await worker.end();
    }
  });

  it('a message is sent only when the request commits', async () => {
    const o = await freshOrg(t);
    const to = phone();
    const bad = await t.call('POST', '/invites', { ...as(o, 'admin'), body: { name: 'Nobody', phone: to, purpose: '', expectedAt: new Date().toISOString(), channel: 'sms' } });
    expect(bad.status).toBe(400);
    const good = await invite(o, { phone: to });
    expect((await outboxOf(o.orgId)).rows.filter((r) => r.kind === 'message')).toHaveLength(1);
    await t.drain();
    expect(t.messages().filter((m) => m.to === to)).toEqual([expect.objectContaining({ channel: 'sms', text: expect.stringContaining(good.pass.number) })]);
    expect((await outboxOf(o.orgId)).rows).toEqual([]);
  });

  it('retries with backoff, and keeps a row as failed after a permanent failure', async () => {
    const o = await freshOrg(t);
    const sms = jest.spyOn(transport(), 'sms').mockResolvedValueOnce({ ok: false, permanent: false, error: 'Twilio answered 503' });
    const to = phone();
    await invite(o, { phone: to });
    await t.drain();
    let [row] = (await outboxOf(o.orgId)).rows;
    expect(row).toMatchObject({ attempts: 1, last_error: 'Twilio answered 503', failed_at: null });
    expect(new Date(row.next_at).getTime()).toBeGreaterThan(Date.now() + 20_000);
    expect(backoffSeconds(1)).toBe(30);
    expect(backoffSeconds(3)).toBe(120);
    expect(backoffSeconds(20)).toBe(3600);

    // Due again: sent, and the row is gone.
    await sqlAs('owner', (c) => c.query('update outbox set next_at = now() where org_id = $1', [o.orgId]));
    await t.drain();
    expect(t.messages().filter((m) => m.to === to)).toHaveLength(1);
    expect((await outboxOf(o.orgId)).rows).toEqual([]);

    sms.mockResolvedValueOnce({ ok: false, permanent: true, error: 'Twilio answered 400' });
    await invite(o);
    await t.drain();
    [row] = (await outboxOf(o.orgId)).rows;
    expect(row).toMatchObject({ attempts: 1, last_error: 'Twilio answered 400', failed_at: expect.any(Date) });
    sms.mockRestore();
  });

  it('a pass email carries an HTML card and the QR code as an inline image', async () => {
    const o = await freshOrg(t);
    const to = `card-${randomUUID().slice(0, 6)}@example.com`;
    const p = await invite(o, { channel: 'email', email: to, name: 'Ali <b>Khan</b>' });
    await t.drain();
    const mail = transport().sent.find((m) => m.kind === 'email' && m.to === to);
    expect(mail).toMatchObject({ subject: expect.stringContaining(p.pass.number), text: expect.stringMatching(/give the code \d{6}\./), inline: ['pass-qr'] });
    const html = mail?.kind === 'email' ? mail.html! : '';
    expect(html).toContain('src="cid:pass-qr"');
    expect(html).toContain('Ali &lt;b&gt;Khan&lt;/b&gt;');
    expect(html).not.toContain('<b>Khan');
    // The same one-time code in the card as in the plain-text part.
    const code = /code (\d{6})/.exec(mail?.kind === 'email' ? mail.text : '')![1]!;
    expect(html.replace(/<[^>]+>/g, '')).toContain(code);
    expect((await outboxOf(o.orgId)).rows).toEqual([]);
  });

  it('a WhatsApp message that cannot be delivered goes by SMS, and the pass says so', async () => {
    const o = await freshOrg(t);
    const p = await invite(o, { channel: 'whatsapp' });
    expect(p.deliveredVia).toBe('whatsapp');
    const to = '+92 300 7770000';
    // As a live provider would: WhatsApp accepted at the request, refused by the worker.
    await sqlAs('owner', (c) =>
      c.query("insert into outbox (org_id, kind, channel, recipient, body, pass_id) values ($1, 'message', 'whatsapp', $2, 'Your pass', $3)", [o.orgId, to, p.pass.id]),
    );
    await t.drain();
    expect(t.messages().filter((m) => m.to === to).map((m) => m.channel)).toEqual(['sms']);
    const pass = await t.call('GET', `/passes/${p.pass.id}`, as(o, 'admin'));
    expect(pass.body.deliveredVia).toBe('sms');
  });

  it('pushes go to the phones of the roles named when sent; a dead token is forgotten', async () => {
    const o = await freshOrg(t);
    const [adminPhone, guardPhone] = [`ExponentPushToken[${randomUUID()}]`, `ExponentPushToken[${randomUUID()}]`];
    await t.call('POST', '/devices', { token: o.admin.token, body: { token: adminPhone, platform: 'ios' } });
    await t.call('POST', '/devices', { token: o.guard.token, body: { token: guardPhone, platform: 'android' } });
    const push = jest.spyOn(transport(), 'push').mockImplementationOnce(async (msgs) => msgs.map((m) => ({ token: m.token, ok: m.token !== guardPhone, unregistered: m.token === guardPhone })));
    await t.call('POST', '/emergency/start', as(o, 'guard'));
    await t.drain();
    expect(push.mock.calls[0]![0].map((m) => m.token).sort()).toEqual([adminPhone, guardPhone].sort());
    const left = await sqlAs('owner', (c) => c.query('select token from account.devices where token = any($1)', [[adminPhone, guardPhone]]));
    expect(left.rows).toEqual([{ token: adminPhone }]);
    push.mockRestore();
  });

  it('runs the outbox on a queue of its own, so sweeps never hold it up', () => {
    const all = schedules('Asia/Karachi');
    expect(all.filter((x) => x.queue === OUTBOX_QUEUE).map((x) => x.id)).toEqual(['outbox']);
    expect(all.find((x) => x.id === 'retention')!.repeat).toEqual({ pattern: '0 2 * * *', tz: 'Asia/Karachi' });
  });

  it('logs and keeps no message text, number or query parameters when a statement fails', async () => {
    const { safeError } = await import('../src/delivery/safe-error');
    const failed = Object.assign(new Error('Failed query: update passes set x = $1\nparams: +923001234567'), { cause: new Error('relation "passes" does not exist') });
    expect(safeError(failed)).toBe('relation "passes" does not exist');
    expect(safeError(new Error('Failed query: select $1\nparams: +923001234567'))).toBe('failed');
  });
});

describe('sweeps', () => {
  it('alerts once when a visitor overstays, and not when the organization turned it off', async () => {
    const o = await freshOrg(t);
    const p = await invite(o);
    await t.call('POST', `/visits/${p.visit.id}/check-in`, { ...as(o, 'guard'), body: {} });
    await sqlAs('owner', (c) => c.query("update passes set valid_to = now() - interval '1 minute' where id = $1", [p.pass.id]));
    expect(await sweeps().overstays(o.orgId)).toBe(1);
    expect(await sweeps().overstays(o.orgId)).toBe(0);
    const alerts = await t.call('GET', '/alerts', as(o, 'guard'));
    expect(alerts.body.items.filter((a: { type: string }) => a.type === 'overstay')).toEqual([
      expect.objectContaining({ title: expect.stringMatching(/overstayed$/), body: 'The pass expired and the visitor is still on site.', target: { type: 'visit', id: p.visit.id } }),
    ]);

    const quiet = await freshOrg(t);
    await t.call('PATCH', '/settings', { ...as(quiet, 'admin'), body: { overstayAlerts: false } });
    const q = await invite(quiet);
    await t.call('POST', `/visits/${q.visit.id}/check-in`, { ...as(quiet, 'guard'), body: {} });
    await sqlAs('owner', (c) => c.query("update passes set valid_to = now() - interval '1 minute' where id = $1", [q.pass.id]));
    expect(await sweeps().overstays(quiet.orgId)).toBe(0);
    const visit = await t.call('GET', `/visits/${q.visit.id}`, as(quiet, 'guard'));
    expect(visit.body.status).toBe('overstay');
  });

  it('judges overstay by the newest pass, as the API does', async () => {
    const o = await freshOrg(t);
    const p = await invite(o);
    await t.call('POST', `/visits/${p.visit.id}/check-in`, { ...as(o, 'guard'), body: {} });
    // An older pass of the same visit that has ended: the current one is still valid.
    await sqlAs('owner', (c) =>
      c.query(
        `insert into passes (org_id, visit_id, number, qr_token, token_hash, kid, site_id, valid_from, valid_to, status, issued_by, created_at)
         select org_id, visit_id, number || '-OLD', qr_token, token_hash || 'old', kid, site_id, valid_from - interval '1 day', now() - interval '1 hour', 'used', issued_by, created_at - interval '1 day'
         from passes where id = $1`,
        [p.pass.id],
      ),
    );
    expect(await sweeps().overstays(o.orgId)).toBe(0);
    expect((await t.call('GET', `/visits/${p.visit.id}`, as(o, 'guard'))).body.status).toBe('on_site');
  });

  it('flags equipment still out after the end of the day it was issued, once, for those who verify', async () => {
    const o = await freshOrg(t);
    const res = await t.call('POST', '/equipment', {
      ...as(o, 'guard'),
      body: { driverName: 'Asif Khan', driverCnic: '35202-5566778-1', phone: '+92 321 5550101', plate: 'LHR 6620', vehicleType: 'Truck', people: 1, purpose: 'Delivery', direction: 'in', items: [{ name: 'Boxes', qty: 2 }] },
    });
    expect(res.status).toBe(201);
    expect(await sweeps().endOfDay(o.orgId)).toBe(0);
    // Issued at 10:00 yesterday (on the organization's clock); the end of day was 20:00 yesterday.
    await sqlAs('owner', (c) =>
      c.query(
        "update equipment_passes set created_at = (date_trunc('day', now() at time zone 'Asia/Karachi') - interval '14 hours') at time zone 'Asia/Karachi' where id = $1",
        [res.body.id],
      ),
    );
    expect(await sweeps().endOfDay(o.orgId)).toBe(1);
    expect(await sweeps().endOfDay(o.orgId)).toBe(0);
    const pass = await t.call('GET', `/equipment/${res.body.id}`, as(o, 'guard'));
    expect(pass.body.endOfDayFlaggedAt).toEqual(expect.any(String));
    const guardAlerts = await t.call('GET', '/alerts', as(o, 'guard'));
    expect(guardAlerts.body.items.filter((a: { type: string }) => a.type === 'unreturned').map((a: { title: string }) => a.title)).toEqual([`${res.body.number} still out after end of day`]);
    const staffAlerts = await t.call('GET', '/alerts', as(o, 'staff'));
    expect(staffAlerts.body.items.filter((a: { type: string }) => a.type === 'unreturned')).toEqual([]);
  });

  it('deletes ID images older than the retention, and only those', async () => {
    const o = await relaxedOrg();
    const storage = t.app.get(StorageService);
    const PNG = Buffer.from('89504e470d0a1a0a', 'hex');
    const sign = async () => {
      const r = await t.call('POST', '/uploads/sign', { ...as(o, 'guard'), body: { purpose: 'id_image', contentType: 'image/png' } });
      await fetch(r.body.uploadUrl, { method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: PNG });
      return r.body.key as string;
    };
    const [oldKey, newKey] = [await sign(), await sign()];
    const visits: string[] = [];
    for (const key of [oldKey, newKey]) {
      const v = await t.call('POST', '/visits', {
        ...as(o, 'guard'), body: { visitor: { name: 'Id Person', phone: phone(), idType: 'passport', idNumber: `AB${Math.floor(1e6 + Math.random() * 8e6)}` }, idImageKey: key, purpose: 'x', consent: true },
      });
      expect(v.status).toBe(201);
      visits.push(v.body.visit.id);
    }
    await sqlAs('owner', (c) => c.query("update uploads set created_at = now() - interval '91 days' where key = $1", [oldKey]));
    expect(await sweeps().idImageRetention(o.orgId)).toBe(1);
    expect(await sweeps().idImageRetention(o.orgId)).toBe(0);
    expect(await storage.exists(o.orgId, oldKey)).toBe(false);
    expect(await storage.exists(o.orgId, newKey)).toBe(true);
    // No signed URL is handed out for a purged file.
    expect((await t.call('GET', `/files/${encodeURIComponent(oldKey)}`, as(o, 'admin'))).status).toBe(404);
    expect((await t.call('GET', `/files/${encodeURIComponent(newKey)}`, as(o, 'admin'))).status).toBe(200);
    const keys = await sqlAs('owner', (c) =>
      c.query('select v.id, vr.id_image_key from visits v join visitors vr on vr.id = v.visitor_id where v.id = any($1)', [visits]),
    );
    expect(Object.fromEntries(keys.rows.map((r) => [r.id, r.id_image_key]))).toEqual({ [visits[0]!]: null, [visits[1]!]: newKey });
  });

  it('deletes old report PDFs', async () => {
    const o = await freshOrg(t);
    const res = await t.call('GET', '/reports/export', { ...as(o, 'admin'), query: { range: 'daily' } });
    expect(res.status).toBe(200);
    expect(await sweeps().reportPdfs(o.orgId)).toBe(0);
    expect(await sweeps().reportPdfs(o.orgId, new Date(Date.now() + 60_000))).toBe(1);
    expect(await t.app.get(StorageService).listOlder(o.orgId, 'reports', new Date(Date.now() + 60_000))).toEqual([]);
  });
});

describe('the live WebSocket', () => {
  type Live = { ws: WebSocket; events: { type: string; data: Record<string, unknown> }[]; next: (type: string) => Promise<Record<string, unknown>>; closed: Promise<number> };

  function connect(headers: Record<string, string> = {}, path = '/v1/ws'): Live {
    const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`, { headers });
    const events: Live['events'] = [];
    const waiters: { type: string; resolve: (d: Record<string, unknown>) => void }[] = [];
    ws.on('message', (raw) => {
      const e = JSON.parse(String(raw)) as Live['events'][number];
      const w = waiters.findIndex((x) => x.type === e.type);
      if (w >= 0) waiters.splice(w, 1)[0]!.resolve(e.data);
      else events.push(e);
    });
    const closed = new Promise<number>((resolve) => {
      ws.on('close', (code) => resolve(code));
      ws.on('error', () => resolve(-1));
    });
    const next = (type: string) =>
      new Promise<Record<string, unknown>>((resolve, reject) => {
        const i = events.findIndex((e) => e.type === type);
        if (i >= 0) return resolve(events.splice(i, 1)[0]!.data);
        const timer = setTimeout(() => reject(new Error(`no ${type} event`)), 5000);
        waiters.push({ type, resolve: (d) => (clearTimeout(timer), resolve(d)) });
      });
    return { ws, events, next, closed };
  }
  const signedIn = (who: Who) => connect({ Authorization: `Bearer ${who.token}`, 'X-Org-Id': who.org });
  const quiet = (ms = 300) => new Promise((r) => setTimeout(r, ms));

  it('signs in with headers and sends the on-site count, then every change', async () => {
    const o = await relaxedOrg();
    const live = signedIn(as(o, 'guard'));
    expect(await live.next('ready')).toEqual({ orgId: o.orgId, role: 'guard' });
    expect(await live.next('onsite.count')).toEqual({ count: 0 });
    const v = await walkIn(o);
    await t.drain();
    expect(await live.next('onsite.count')).toEqual({ count: 1 });
    await t.call('POST', `/visits/${v.id}/check-out`, { ...as(o, 'guard'), body: {} });
    await t.drain();
    expect(await live.next('onsite.count')).toEqual({ count: 0 });
    live.ws.close();
  });

  it('signs in with a first message when headers cannot be set', async () => {
    const o = await freshOrg(t);
    const live = connect();
    live.ws.on('open', () => live.ws.send(JSON.stringify({ type: 'auth', token: o.staff.token, orgId: o.orgId })));
    expect(await live.next('ready')).toEqual({ orgId: o.orgId, role: 'staff' });
    live.ws.close();
    const bad = connect();
    bad.ws.on('open', () => bad.ws.send('hello'));
    expect(await bad.closed).toBe(4400);
  });

  it('refuses a bad token, a stranger and a disabled member; other paths are not upgraded', async () => {
    const o = await freshOrg(t);
    const other = await freshOrg(t);
    expect(await connect({ Authorization: 'Bearer nope', 'X-Org-Id': o.orgId }).closed).toBe(4401);
    expect(await signedIn({ token: other.guard.token, org: o.orgId }).closed).toBe(4403);
    expect(await signedIn({ token: o.guard.token, org: 'not-an-id' }).closed).toBe(4403);
    // Turning a member off ends their sessions too.
    await t.call('PATCH', `/members/${o.guard.id}`, { ...as(o, 'admin'), body: { active: false } });
    expect(await signedIn(as(o, 'guard')).closed).toBe(4401);
    expect(await connect({ Authorization: `Bearer ${o.admin.token}`, 'X-Org-Id': o.orgId }, '/v1/other').closed).toBe(-1);
  });

  it('sends alerts and requests only to the roles they are for, and nothing from other organizations', async () => {
    const o = await freshOrg(t);
    const other = await freshOrg(t);
    const [admin, staff, guard, stranger] = [signedIn(as(o, 'admin')), signedIn(as(o, 'staff')), signedIn(as(o, 'guard')), signedIn(as(other, 'admin'))];
    for (const l of [admin, staff, guard, stranger]) await l.next('ready');

    // Emergency: an alert for everyone.
    await t.call('POST', '/emergency/start', as(o, 'guard'));
    await t.drain();
    for (const l of [admin, staff, guard]) expect(await l.next('alert.new')).toMatchObject({ type: 'emergency', title: 'Emergency mode started', alertId: expect.any(String) });

    // A visitor request: only those who decide requests (admin and staff).
    await sqlAs('owner', (c) =>
      c.query("insert into requests (org_id, site_id, visitor_name, phone, purpose, expected_at) values ($1, $2, 'Req Person', '+92 300 1112223', 'Meeting', now() + interval '1 hour')", [o.orgId, o.siteId]),
    );
    await t.drain();
    expect(await admin.next('request.new')).toEqual({ requestId: expect.any(String) });
    expect(await staff.next('request.new')).toEqual({ requestId: expect.any(String) });
    await quiet();
    expect(guard.events.filter((e) => e.type === 'request.new')).toEqual([]);
    expect(stranger.events.filter((e) => e.type !== 'onsite.count')).toEqual([]);
    for (const l of [admin, staff, guard, stranger]) l.ws.close();
  });

  it('closes when the session ends or the member is turned off (on the next check)', async () => {
    const o = await freshOrg(t);
    const [staff, guard] = [signedIn(as(o, 'staff')), signedIn(as(o, 'guard'))];
    await staff.next('ready');
    await guard.next('ready');
    await t.call('POST', '/auth/logout', { token: o.staff.token, body: { refreshToken: o.staff.refreshToken } });
    await t.call('PATCH', `/members/${o.guard.id}`, { ...as(o, 'admin'), body: { active: false } });
    await t.app.get(LiveGateway).recheckAll();
    expect(await staff.closed).toBe(4401);
    expect(await guard.closed).toBe(4401);
  });
});
