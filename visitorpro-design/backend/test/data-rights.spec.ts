/** Visitor data rights (B8): export everything held on a visitor, erase it; and the per-account limits on sensitive reads. */
import { randomUUID } from 'node:crypto';

import { ERASED_NAME } from '../src/visitors/data-rights.service';
import { freshOrg, sqlAs, startApp, type FreshOrg, type TestApp } from './helpers';

let t: TestApp;
beforeAll(async () => {
  t = await startApp();
});
afterAll(() => t.close());

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex');
const as = (o: FreshOrg, role: 'admin' | 'staff' | 'guard') => ({ token: o[role].token, org: o.orgId });
const phone = () => `+92 333 ${Math.floor(1000000 + Math.random() * 8999999)}`;

async function upload(o: FreshOrg, purpose: string): Promise<string> {
  const res = await t.call('POST', '/uploads/sign', { ...as(o, 'guard'), body: { purpose, contentType: 'image/png' } });
  expect(res.status).toBe(201);
  expect((await fetch(res.body.uploadUrl, { method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: PNG })).status).toBe(200);
  return res.body.key as string;
}

/** A visitor who walked in with an ID number and image, plus a request made with the same phone. */
async function visitor(o: FreshOrg) {
  const tel = phone();
  const name = `Data Subject ${randomUUID().slice(0, 6)}`;
  const idImageKey = await upload(o, 'id_image');
  const visit = await t.call('POST', '/visits', {
    ...as(o, 'guard'),
    body: {
      visitor: { name, phone: tel, company: 'Acme', idType: 'passport', idNumber: 'ZX9876543' },
      purpose: 'Meeting', consent: true, consentVersion: 'v1', idImageKey,
    },
  });
  expect(visit.status).toBe(201);
  const requestId = randomUUID();
  await sqlAs('owner', (c) =>
    c.query(
      `insert into requests (id, org_id, site_id, host_id, host_name, visitor_name, phone, company, purpose, expected_at)
       values ($1, $2, $3, $4, 'Front desk', $5, $6, 'Acme', 'Meeting', now() + interval '2 hours')`,
      [requestId, o.orgId, o.siteId, o.staff.id, name, tel],
    ),
  );
  return { visitId: visit.body.visit.id as string, visitorId: visit.body.visit.visitor.id as string, name, tel, idImageKey, requestId };
}

async function relaxedOrg(): Promise<FreshOrg> {
  const o = await freshOrg(t);
  expect((await t.call('PATCH', '/settings', { ...as(o, 'admin'), body: { requireIdScan: false } })).status).toBe(200);
  return o;
}

describe('visitor export', () => {
  it('gives an admin everything held on the visitor, with the full ID, and audits it', async () => {
    const o = await relaxedOrg();
    const v = await visitor(o);
    const res = await t.call('GET', `/visitors/${v.visitorId}/export`, as(o, 'admin'));
    expect(res.status).toBe(200);
    expect(res.body.visitor).toMatchObject({ id: v.visitorId, name: v.name, phone: v.tel, idType: 'passport', idNumber: 'ZX9876543' });
    expect(res.body.visits.map((x: { id: string }) => x.id)).toEqual([v.visitId]);
    expect(res.body.visits[0].passNumbers.length).toBeGreaterThan(0);
    expect(res.body.requests.map((x: { id: string }) => x.id)).toEqual([v.requestId]);
    expect(res.body.files.map((f: { purpose: string }) => f.purpose)).toEqual(['id_image']);
    expect(new URL(res.body.files[0].url).searchParams.get('X-Amz-Expires')).toBe('60');

    const audit = await sqlAs('owner', (c) =>
      c.query("select type from audit_log where org_id = $1 and action = 'visitor.export' and target_id = $2", [o.orgId, v.visitorId]),
    );
    expect(audit.rows).toEqual([{ type: 'id_access' }]);
  });

  it('is for admins only, and another organization sees nothing', async () => {
    const o = await relaxedOrg();
    const v = await visitor(o);
    for (const role of ['staff', 'guard'] as const) {
      const res = await t.call('GET', `/visitors/${v.visitorId}/export`, as(o, role));
      expect([res.status, res.body.code]).toEqual([403, 'forbidden']);
    }
    const other = await relaxedOrg();
    const cross = await t.call('GET', `/visitors/${v.visitorId}/export`, as(other, 'admin'));
    expect([cross.status, cross.body.code]).toEqual([404, 'not_found']);
    const crossErase = await t.call('POST', `/visitors/${v.visitorId}/erase`, { ...as(other, 'admin'), body: { reason: 'x' } });
    expect([crossErase.status, crossErase.body.code]).toEqual([404, 'not_found']);
    expect((await t.call('GET', '/visitors/not-a-uuid/export', as(o, 'admin'))).status).toBe(404);
  });
});

describe('visitor erasure', () => {
  it('refuses while the visitor is on site, and without a reason', async () => {
    const o = await relaxedOrg();
    const v = await visitor(o);
    const onSite = await t.call('POST', `/visitors/${v.visitorId}/erase`, { ...as(o, 'admin'), body: { reason: 'Asked by email' } });
    expect([onSite.status, onSite.body.code]).toEqual([409, 'visitor_on_site']);
    await t.call('POST', `/visits/${v.visitId}/check-out`, { ...as(o, 'guard'), body: {} });
    const noReason = await t.call('POST', `/visitors/${v.visitorId}/erase`, { ...as(o, 'admin'), body: { reason: '' } });
    expect([noReason.status, noReason.body.code]).toEqual([400, 'validation']);
    const staff = await t.call('POST', `/visitors/${v.visitorId}/erase`, { ...as(o, 'staff'), body: { reason: 'x' } });
    expect([staff.status, staff.body.code]).toEqual([403, 'forbidden']);
  });

  it('removes who the visitor was but keeps the visit, and deletes the ID image', async () => {
    const o = await relaxedOrg();
    const v = await visitor(o);
    await t.call('POST', `/visits/${v.visitId}/check-out`, { ...as(o, 'guard'), body: {} });
    const res = await t.call('POST', `/visitors/${v.visitorId}/erase`, { ...as(o, 'admin'), body: { reason: 'Asked by email' } });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ visitorId: v.visitorId, visits: 1, requests: 1, files: 1 });

    const visit = await t.call('GET', `/visits/${v.visitId}`, as(o, 'admin'));
    expect(visit.status).toBe(200);
    expect(visit.body.status).toBe('left');
    expect(visit.body.visitor).toMatchObject({ name: ERASED_NAME, phone: '', company: '', idType: null, idNumberMasked: null });
    const reveal = await t.call('POST', `/visits/${v.visitId}/reveal-id`, as(o, 'admin'));
    expect(reveal.status).not.toBe(200);

    const file = await t.call('GET', `/files/${encodeURIComponent(v.idImageKey)}`, as(o, 'admin'));
    expect(file.status).toBe(404);

    const stored = await sqlAs('owner', async (c) => ({
      visitor: (await c.query('select name, phone, id_number_cipher, id_number_hash, id_image_key from visitors where id = $1', [v.visitorId])).rows[0],
      request: (await c.query('select visitor_name, phone from requests where id = $1', [v.requestId])).rows[0],
      audit: (await c.query("select type, summary from audit_log where org_id = $1 and action = 'visitor.erase'", [o.orgId])).rows,
      upload: (await c.query('select purged_at from uploads where org_id = $1 and key = $2', [o.orgId, v.idImageKey])).rows[0],
    }));
    expect(stored.visitor).toEqual({ name: ERASED_NAME, phone: '', id_number_cipher: null, id_number_hash: null, id_image_key: null });
    expect(stored.request).toEqual({ visitor_name: ERASED_NAME, phone: '' });
    expect(stored.upload.purged_at).not.toBeNull();
    expect(stored.audit).toHaveLength(1);
    expect(stored.audit[0].type).toBe('admin');
    expect(stored.audit[0].summary).not.toContain(v.name);

    // The same person walking in again is a new visitor, not matched to the erased one.
    const again = await t.call('POST', '/visits', {
      ...as(o, 'guard'),
      body: { visitor: { name: v.name, phone: v.tel, company: 'Acme' }, purpose: 'Meeting', consent: true, consentVersion: 'v1' },
    });
    expect(again.status).toBe(201);
    expect(again.body.visit.visitor.id).not.toBe(v.visitorId);
  });
});

describe('per-account limits on sensitive reads', () => {
  let limited: TestApp;
  beforeAll(async () => {
    limited = await startApp({ RATE_LIMITS: 'on' });
  });
  afterAll(() => limited.close());

  it('stops an account after 30 ID reveals an hour; another account is not affected', async () => {
    const o = await freshOrg(limited);
    expect((await limited.call('PATCH', '/settings', { ...as(o, 'admin'), body: { requireIdScan: false } })).status).toBe(200);
    const visit = await limited.call('POST', '/visits', {
      ...as(o, 'guard'),
      body: { visitor: { name: 'Limit Test', phone: phone(), company: 'Acme', idType: 'passport', idNumber: 'LM1234567' }, purpose: 'Meeting', consent: true, consentVersion: 'v1' },
    });
    expect(visit.status).toBe(201);
    const reveal = (who: FreshOrg['admin']) => limited.call('POST', `/visits/${visit.body.visit.id}/reveal-id`, { token: who.token, org: o.orgId });
    for (let i = 0; i < 30; i++) expect((await reveal(o.guard)).status).toBe(200);
    const blocked = await reveal(o.guard);
    expect([blocked.status, blocked.body.code]).toEqual([429, 'rate_limited']);
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
    expect((await reveal(o.admin)).status).toBe(200);
  });

  it('stops an account after 60 one-time code lookups in 10 minutes', async () => {
    const o = await freshOrg(limited);
    const lookup = () => limited.call('POST', '/passes/lookup-code', { ...as(o, 'guard'), body: { code: '000000', siteId: null } });
    for (let i = 0; i < 60; i++) expect((await lookup()).status).not.toBe(429);
    const blocked = await lookup();
    expect([blocked.status, blocked.body.code]).toEqual([429, 'rate_limited']);
  });
});
