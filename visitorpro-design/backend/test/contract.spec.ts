/**
 * Contract test: every implemented route in docs/openapi.yaml is served and answers as the contract says
 * (every call goes through assertContract), and the server serves no route the contract lacks.
 */
import { randomUUID } from 'node:crypto';

import request from 'supertest';
import { parse as parseYaml } from 'yaml';
import { readFileSync } from 'node:fs';

import { openapiDocument, openapiPath } from '../src/health/health.controller';
import { passCardToken } from '../src/passes/pass-card';
import { freshOrg, googleToken, newAccount, sqlAs, startApp, touched, type TestApp } from './helpers';

type Spec = { paths: Record<string, Record<string, { 'x-milestone'?: string }>> };
const spec = openapiDocument() as Spec;
const IMPLEMENTED = ['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'W2', 'W4', 'W5', 'SSO', 'CARD'];
const implementedOps = Object.entries(spec.paths).flatMap(([path, ops]) =>
  Object.entries(ops)
    .filter(([, op]) => typeof op === 'object' && op && IMPLEMENTED.includes(op['x-milestone'] ?? ''))
    .map(([method]) => `${method.toUpperCase()} ${path}`),
);

let t: TestApp;
beforeAll(async () => {
  t = await startApp();
});
afterAll(() => t.close());

it('serves the contract at /v1/openapi.json', async () => {
  const res = await t.call('GET', '/openapi.json');
  expect(res.body).toEqual(parseYaml(readFileSync(openapiPath(), 'utf8')));
});

it('serves exactly the implemented routes of the contract', () => {
  const router = (t.app.getHttpAdapter().getInstance() as { router: { stack: { route?: { path: string; methods: Record<string, boolean> } }[] } }).router;
  const served = router.stack
    // Nest adds a catch-all for its 404 answer.
    .filter((l) => l.route && !l.route.path.includes('*'))
    .flatMap((l) => Object.keys(l.route!.methods).map((m) => `${m.toUpperCase()} ${l.route!.path.replace(/^\/v1/, '').replace(/:(\w+)/g, '{$1}')}`));
  expect(new Set(served)).toEqual(new Set(implementedOps));
});

it('answers every implemented route as the contract says', async () => {
  const o = await freshOrg(t);
  const admin = { token: o.admin.token, org: o.orgId };
  const joiner = await newAccount(t);
  await t.call('GET', '/health');
  await t.call('GET', '/me', { token: joiner.token });
  await t.call('PATCH', '/me', { token: joiner.token, body: { title: 'Visitor desk' } });
  await t.call('GET', '/orgs/mine', { token: o.admin.token });
  await t.call('PATCH', `/orgs/${o.orgId}`, { ...admin, body: { size: '11-50' } });
  const code = await t.call('POST', `/orgs/${o.orgId}/code`, admin);
  const jr = await t.call('POST', '/orgs/join', { token: joiner.token, body: { code: code.body.code } });
  await t.call('GET', '/orgs/join', { token: joiner.token });
  await t.call('GET', '/join-requests', admin);
  await t.call('POST', `/join-requests/${jr.body.id}/decision`, { ...admin, body: { decision: 'approve' } });
  await t.call('GET', '/members', admin);
  await t.call('GET', '/members/lookup', { ...admin, query: { username: joiner.username } });
  const extra = await newAccount(t);
  await t.call('POST', '/members', { ...admin, body: { username: extra.username, role: 'guard' } });
  await t.call('PATCH', `/members/${extra.id}`, { ...admin, body: { role: 'staff' } });
  await t.call('DELETE', `/members/${extra.id}`, admin);
  await t.call('GET', '/settings', admin);
  await t.call('PATCH', '/settings', { ...admin, body: { capacity: 12 } });
  const signed = await t.call('POST', '/auth/login', { body: { username: joiner.username, password: 'password123' } });
  const refreshed = await t.call('POST', '/auth/refresh', { body: { refreshToken: signed.body.tokens.refreshToken } });
  await t.call('POST', '/auth/change-password', { token: refreshed.body.accessToken, body: { currentPassword: 'password123', newPassword: 'password456' } });
  await t.call('POST', '/auth/logout', { token: refreshed.body.accessToken, body: { refreshToken: refreshed.body.refreshToken } });
  await t.call('POST', '/auth/password/forgot', { body: { email: `${joiner.username}@example.com` } });
  const token = /token=([\w-]+)/.exec(t.mailer.outbox.at(-1)!.text)![1]!;
  await t.call('POST', '/auth/password/reset', { body: { token, newPassword: 'password789' } });
  // B2: visits, uploads, files.
  const guard = { token: o.guard.token, org: o.orgId };
  const up = await t.call('POST', '/uploads/sign', { ...guard, body: { purpose: 'id_image', contentType: 'image/jpeg' } });
  await fetch(up.body.uploadUrl, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) });
  const visitor = { name: 'Contract Visitor', phone: '+92 300 7654321', idType: 'cnic', idNumber: '35202-7777777-1' };
  await t.call('POST', '/visits/check', { ...guard, body: { name: visitor.name, phone: visitor.phone } });
  const created = await t.call('POST', '/visits', { ...guard, body: { visitor, purpose: 'Audit', consent: true, idImageKey: up.body.key } });
  const visitId = created.body.visit.id as string;
  await t.call('GET', '/visits', guard);
  await t.call('GET', '/visits/counts', guard);
  await t.call('GET', '/visits/summary', guard);
  await t.call('GET', `/visits/${visitId}`, guard);
  await t.call('POST', `/visits/${visitId}/reveal-id`, guard);
  await t.call('GET', `/files/${encodeURIComponent(up.body.key as string)}`, guard);
  await t.call('POST', `/visits/${visitId}/check-out`, { ...guard, body: {} });
  await t.call('POST', `/visits/${visitId}/check-in`, { ...guard, body: {} });
  await t.call('GET', '/hosts', guard);
  // B3: invites and passes.
  const staff = { token: o.staff.token, org: o.orgId };
  const expectedAt = new Date(Date.now() + 3_600_000).toISOString();
  const invite = await t.call('POST', '/invites', { ...staff, body: { name: 'Contract Guest', phone: '+92 300 1234567', purpose: 'Demo', expectedAt, channel: 'sms' } });
  const passId = invite.body.pass.id as string;
  await t.call('GET', '/passes', guard);
  await t.call('GET', '/passes/counts', guard);
  await t.call('GET', '/passes/gate-list', guard);
  await t.call('GET', '/passes/keys', guard);
  await t.call('GET', `/passes/${passId}`, guard);
  await t.call('POST', '/passes/scan', { ...guard, body: { token: invite.body.pass.qrToken, siteId: null } });
  await t.call('POST', '/passes/lookup-code', { ...guard, body: { code: invite.body.pass.number, siteId: o.siteId } });
  await t.call('POST', `/passes/${passId}/resend`, { ...staff, body: { channel: 'whatsapp' } });
  const card = passCardToken(process.env.JWT_SECRET!, o.orgId, passId);
  await t.call('GET', `/p/${card}`);
  await t.call('GET', `/p/${card}/qr.png`);
  await t.call('POST', `/passes/${passId}/revoke`, { ...staff, body: { reason: 'Meeting cancelled' } });
  // B4: requests, alerts, devices, watchlist, emergency.
  const requestId = randomUUID();
  await sqlAs('owner', (c) =>
    c.query(`insert into requests (id, org_id, site_id, host_name, visitor_name, phone, purpose, expected_at) values ($1, $2, $3, 'Desk', 'Contract Caller', '+92 300 1112223', 'Demo', now() + interval '2 hours')`,
      [requestId, o.orgId, o.siteId]),
  );
  await t.call('GET', '/requests', admin);
  const approved = await t.call('POST', `/requests/${requestId}/decision`, { ...admin, body: { decision: 'approve' } });
  await t.call('POST', `/visits/${approved.body.visitId}/check-in`, { ...guard, body: {} });
  await t.call('POST', '/devices', { token: o.guard.token, body: { token: `ExponentPushToken[${randomUUID()}]`, platform: 'ios' } });
  await t.call('DELETE', `/devices/${encodeURIComponent('ExponentPushToken[gone]')}`, { token: o.guard.token });
  const entry = await t.call('POST', '/watchlist', { ...admin, body: { name: 'Contract Banned', reason: 'banned' } });
  await t.call('GET', '/watchlist', admin);
  await t.call('DELETE', `/watchlist/${entry.body.id}`, admin);
  await t.call('GET', '/emergency', guard);
  await t.call('POST', '/emergency/start', guard);
  await t.call('GET', '/emergency/roll-call', guard);
  await t.call('POST', '/emergency/mark-safe', { ...guard, body: { visitId: approved.body.visitId, safe: true } });
  await t.call('POST', '/emergency/alert-security', staff);
  await t.call('POST', '/emergency/end', admin);
  const alerts = await t.call('GET', '/alerts', guard);
  await t.call('GET', '/alerts/count', guard);
  await t.call('POST', `/alerts/${alerts.body.items[0].id}/read`, guard);
  await t.call('POST', '/alerts/read-all', guard);
  // B5: equipment passes.
  const eq = await t.call('POST', '/equipment', {
    ...guard,
    body: { driverName: 'Contract Driver', driverCnic: '35202-1234567-1', phone: '0300 1234567', plate: 'lea 1234', vehicleType: 'Van', people: 2, purpose: 'Delivery', direction: 'in', items: [{ name: 'Boxes', qty: 3 }] },
  });
  await t.call('GET', '/equipment', guard);
  await t.call('GET', '/equipment/counts', guard);
  await t.call('GET', `/equipment/${eq.body.id}`, guard);
  await t.call('POST', `/equipment/${eq.body.id}/reveal-id`, guard);
  await t.call('POST', `/equipment/${eq.body.id}/return-check`, { ...guard, body: { items: [{ itemId: eq.body.items[0].id, qtyReturned: 3 }], vehicleChecks: [true, true, true] } });
  await t.call('POST', `/equipment/${eq.body.id}/reopen`, { ...admin, body: { reason: 'Recount' } });
  // B6: reports and the audit log.
  for (const range of ['daily', 'weekly', 'monthly']) await t.call('GET', '/reports', { ...admin, query: { range } });
  await t.call('GET', '/reports/export', { ...admin, query: { range: 'weekly' } });
  const auditPage = await t.call('GET', '/audit', { ...admin, query: { limit: '2' } });
  await t.call('GET', '/audit', { ...admin, query: { type: 'passes', cursor: auditPage.body.nextCursor } });
  await t.call('GET', '/audit/export', { ...admin, query: { type: 'id_access' } });
  // W5: the organization's playbook.
  const pb = await t.call('GET', '/playbook', { token: o.guard.token, org: o.orgId });
  const { purposes, equipmentPurposes, rules, scenarios } = pb.body.playbook;
  await t.call('PUT', '/playbook', { ...admin, body: { purposes, equipmentPurposes, rules, scenarios } });
  await t.call('DELETE', '/playbook', admin);
  // W4: report schedules and audit search.
  await t.call('GET', '/reports/schedules', admin);
  await t.call('PUT', '/reports/schedules/weekly', { ...admin, body: { enabled: true, recipients: [o.admin.id] } });
  await t.call('GET', '/audit', { ...admin, query: { q: 'pass', from: '2020-01-01T00:00:00Z', to: '2099-01-01T00:00:00Z' } });
  // W2: the web console's visits export, with a date window.
  await t.call('GET', '/visits/export', { ...admin, query: { status: 'all', from: '2020-01-01T00:00:00Z', to: '2099-01-01T00:00:00Z' } });
  // B8: visitor data rights (the walk-in above may still be on site, so erasure may answer 409; both are checked against the contract).
  const subject = created.body.visit.visitor.id;
  await t.call('GET', `/visitors/${subject}/export`, admin);
  await t.call('POST', `/visitors/${subject}/erase`, { ...admin, body: { reason: 'Contract walk' } });
  // SSO: sign in with Google (a new account), and connect Google to an existing one.
  await t.call('POST', '/auth/google', { body: { idToken: googleToken(t) } });
  await t.call('POST', '/me/google', { token: joiner.token, body: { idToken: googleToken(t, { email: `${joiner.username}@example.com` }) } });
  // The page the password-reset email opens.
  await t.call('GET', '/reset-password', { query: { token: `reset_${'a'.repeat(43)}` } });
  expect([...touched].sort()).toEqual(expect.arrayContaining([...implementedOps].sort()));
});

it('answers unknown routes and bad JSON with {code, message}', async () => {
  const server = t.app.getHttpServer();
  const unknown = await request(server).get('/v1/nothing-here');
  expect([unknown.status, unknown.body]).toEqual([404, { code: 'not_found', message: 'Not found' }]);
  const badJson = await request(server).post('/v1/auth/login').set('Content-Type', 'application/json').set('Idempotency-Key', randomUUID()).send('{"username":');
  expect([badJson.status, badJson.body.code]).toEqual([400, 'validation']);
  expect(unknown.headers['x-powered-by']).toBeUndefined();
  expect(unknown.headers['cache-control']).toBe('no-store');
});
