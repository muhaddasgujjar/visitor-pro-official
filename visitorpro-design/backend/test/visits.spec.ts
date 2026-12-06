/** Visits, uploads, files and ID protection (B2), against Postgres and the S3 store. */
import { randomUUID } from 'node:crypto';

import { verifyQr } from '../src/keys/org-keys';
import { SEED, asTenant, freshOrg, sqlAs, startApp, type FreshOrg, type TestApp } from './helpers';
import { SEED_IDS } from '../scripts/seed';

let t: TestApp;
let sara: string; // Crescent admin
let hamza: string; // Crescent staff
let maryam: string; // Crescent staff
let imran: string; // Crescent guard
const crescent = SEED.orgs.crescent;

beforeAll(async () => {
  t = await startApp();
  const token = async (u: string) => (await t.signIn(u)).tokens.accessToken;
  [sara, hamza, maryam, imran] = [await token('sara.qureshi'), await token('hamza.ali'), await token('maryam.noor'), await token('imran.shah')];
});
afterAll(() => t.close());

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex');

async function upload(token: string, org: string, purpose: string, put = true): Promise<string> {
  const res = await t.call('POST', '/uploads/sign', { token, org, body: { purpose, contentType: 'image/png' } });
  expect(res.status).toBe(201);
  if (put) {
    const r = await fetch(res.body.uploadUrl, { method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: PNG });
    expect(r.status).toBe(200);
  }
  return res.body.key as string;
}

const walkIn = (extra: Record<string, unknown> = {}, visitor: Record<string, unknown> = {}) => ({
  visitor: { name: `Walk In ${randomUUID().slice(0, 8)}`, phone: `+92 333 ${Math.floor(1000000 + Math.random() * 8999999)}`, company: 'Acme', ...visitor },
  purpose: 'Meeting',
  consent: true,
  consentVersion: 'v1',
  ...extra,
});

/** An org with no ID or photo requirement, so tests can register quickly. */
async function relaxedOrg(): Promise<FreshOrg> {
  const o = await freshOrg(t);
  const res = await t.call('PATCH', '/settings', { token: o.admin.token, org: o.orgId, body: { requireIdScan: false } });
  expect(res.status).toBe(200);
  return o;
}

describe('reading visits', () => {
  it('lists the seeded visits with derived overstay, filters and search', async () => {
    const all = await t.call('GET', '/visits', { token: sara, org: crescent, query: { limit: '100' } });
    expect(all.status).toBe(200);
    const byName = (n: string) => all.body.items.find((v: { visitor: { name: string } }) => v.visitor.name === n);
    expect(byName('Bilal Ahmed').status).toBe('overstay');
    expect(byName('Rina Sari').status).toBe('on_site');
    expect(byName('Rina Sari').visitor.idNumberMasked).toBe('·····-·······-4821');
    expect(JSON.stringify(all.body)).not.toContain(SEED_IDS.rina);

    const onSite = await t.call('GET', '/visits', { token: imran, org: crescent, query: { status: 'on_site' } });
    expect(onSite.body.items.map((v: { status: string }) => v.status).sort()).toEqual(expect.arrayContaining(['on_site', 'overstay']));
    const search = await t.call('GET', '/visits', { token: imran, org: crescent, query: { q: 'nova', status: 'all' } });
    expect(search.body.items.length).toBeGreaterThan(0);
    for (const v of search.body.items) expect(`${v.visitor.company} ${v.visitor.name}`.toLowerCase()).toContain('nova');
    const bad = await t.call('GET', '/visits', { token: imran, org: crescent, query: { status: 'gone' } });
    expect([bad.status, bad.body.code]).toEqual([400, 'validation']);
  });

  it('counts by filter and summarises the home screen', async () => {
    const counts = await t.call('GET', '/visits/counts', { token: sara, org: crescent });
    expect(counts.status).toBe(200);
    expect(counts.body.overstay).toBeGreaterThanOrEqual(1);
    expect(counts.body.on_site).toBeGreaterThanOrEqual(counts.body.overstay);
    const summary = await t.call('GET', '/visits/summary', { token: hamza, org: crescent });
    expect(summary.status).toBe(200);
    expect(summary.body).toMatchObject({ capacity: 40, onSite: counts.body.on_site, overstay: counts.body.overstay });
    expect(summary.body.staffOnDuty).toBeGreaterThanOrEqual(4);
  });

  it('shows a detail with timeline and pass; hosts are members who are not guards', async () => {
    const detail = await t.call('GET', `/visits/${SEED.visits.hira}`, { token: hamza, org: crescent });
    expect(detail.status).toBe(200);
    expect(detail.body.timeline.map((e: { type: string }) => e.type)).toEqual(['registered', 'checked_in', 'checked_out']);
    expect(detail.body.pass.number).toBe('VP-0466');
    const missing = await t.call('GET', `/visits/${randomUUID()}`, { token: hamza, org: crescent });
    expect([missing.status, missing.body.code]).toEqual([404, 'not_found']);

    const hosts = await t.call('GET', '/hosts', { token: imran, org: crescent });
    expect(hosts.body.map((h: { name: string }) => h.name)).toEqual(['Hamza Ali', 'Maryam Noor', 'Sara Qureshi']);
  });
});

describe('registering a walk-in', () => {
  it('registers with an encrypted ID and a signed, verifiable QR pass', async () => {
    const o = await relaxedOrg();
    const body = walkIn({ hostId: o.staff.id }, { idType: 'cnic', idNumber: '35202-5550001-3' });
    const res = await t.call('POST', '/visits', { token: o.guard.token, org: o.orgId, body });
    expect(res.status).toBe(201);
    expect(res.body.visit).toMatchObject({ status: 'on_site', hostName: 'Saad Staff', siteId: o.siteId, passNumber: 'VP-0001' });
    expect(res.body.visit.visitor.idNumberMasked).toBe('·····-·······-0013');
    expect(res.body.pass).toMatchObject({ number: 'VP-0001', status: 'active' });

    // At rest: no plaintext anywhere in the row.
    const row = await sqlAs('owner', (c) => c.query('select v.*, encode(v.id_number_cipher, \'hex\') as hex from visitors v where org_id = $1', [o.orgId]));
    expect(JSON.stringify(row.rows)).not.toContain('5550001');
    expect(row.rows[0].id_number_hash).toMatch(/^[0-9a-f]{64}$/);

    // The QR token verifies with the org's published key and names this pass.
    const key = await sqlAs('owner', (c) => c.query("select kid, public_key from org_keys where org_id = $1 and purpose = 'pass_signing'", [o.orgId]));
    const payload = verifyQr(res.body.pass.qrToken, key.rows[0].public_key);
    expect(payload).toMatchObject({ org: o.orgId, pass: res.body.pass.id, site: o.siteId, kid: key.rows[0].kid });
    // A tampered token does not.
    const [h, p, sig] = (res.body.pass.qrToken as string).split('.');
    const longer = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p!, 'base64url').toString()), exp: 9999999999 })).toString('base64url');
    expect(verifyQr(`${h}.${longer}.${sig}`, key.rows[0].public_key)).toBeNull();
    // Another org's key does not verify it.
    const other = await sqlAs('owner', (c) => c.query("select public_key from org_keys where org_id = $1 and purpose = 'pass_signing'", [crescent]));
    expect(verifyQr(res.body.pass.qrToken, other.rows[0].public_key)).toBeNull();

    // The second pass number follows.
    const second = await t.call('POST', '/visits', { token: o.guard.token, org: o.orgId, body: walkIn() });
    expect(second.body.pass.number).toBe('VP-0002');
  });

  it('replays an idempotent create instead of registering twice', async () => {
    const o = await relaxedOrg();
    const key = randomUUID();
    const body = walkIn();
    const a = await t.call('POST', '/visits', { token: o.guard.token, org: o.orgId, body, key });
    const b = await t.call('POST', '/visits', { token: o.guard.token, org: o.orgId, body, key });
    expect(a.status).toBe(201);
    expect(b.body).toEqual(a.body);
    const n = await sqlAs('owner', (c) => c.query('select count(*)::int as n from visits where org_id = $1', [o.orgId]));
    expect(n.rows[0].n).toBe(1);
  });

  it('applies the organization rules in the mock order', async () => {
    const o = await freshOrg(t); // requireIdScan and consent on by default
    const call = (body: unknown) => t.call('POST', '/visits', { token: o.guard.token, org: o.orgId, body });
    const missing = await call({ visitor: { name: '', phone: '1' }, purpose: 'x', consent: true });
    expect([missing.status, missing.body.code]).toEqual([400, 'validation']);
    const badCnic = await call(walkIn({}, { idType: 'cnic', idNumber: '123' }));
    expect([badCnic.status, badCnic.body.code]).toEqual([400, 'validation']);
    const noId = await call(walkIn());
    expect([noId.status, noId.body.code]).toEqual([400, 'id_required']);
    const idImageKey = await upload(o.guard.token, o.orgId, 'id_image');
    const noConsent = await call(walkIn({ idImageKey, consent: false }, { idType: 'cnic', idNumber: '35202-5550002-3' }));
    expect([noConsent.status, noConsent.body.code]).toEqual([400, 'consent_required']);
    const policy = await t.call('PATCH', `/orgs/${o.orgId}`, { token: o.admin.token, org: o.orgId, body: { photoPolicy: 'required' } });
    expect(policy.status).toBe(200);
    const noPhoto = await call(walkIn({ idImageKey }, { idType: 'cnic', idNumber: '35202-5550002-3' }));
    expect([noPhoto.status, noPhoto.body.code]).toEqual([400, 'photo_required']);
  });

  it('accepts only unused, uploaded keys of this organization and purpose', async () => {
    const o = await relaxedOrg();
    const other = await relaxedOrg();
    const reg = (body: unknown, org = o) => t.call('POST', '/visits', { token: org.guard.token, org: org.orgId, body });
    const theirs = await upload(other.guard.token, other.orgId, 'visitor_photo');
    expect((await reg(walkIn({ photoKey: theirs }))).body.code).toBe('validation');
    const idKey = await upload(o.guard.token, o.orgId, 'id_image');
    expect((await reg(walkIn({ photoKey: idKey }))).body.code).toBe('validation');
    const notUploaded = await upload(o.guard.token, o.orgId, 'visitor_photo', false);
    expect((await reg(walkIn({ photoKey: notUploaded }))).body.code).toBe('validation');
    const photo = await upload(o.guard.token, o.orgId, 'visitor_photo');
    expect((await reg(walkIn({ photoKey: photo }))).status).toBe(201);
    expect((await reg(walkIn({ photoKey: photo }))).body.code).toBe('validation');
  });

  it('keeps an offline check-in time and when it synced; a future time is ignored', async () => {
    const o = await relaxedOrg();
    const at = new Date(Date.now() - 20 * 60_000).toISOString();
    const res = await t.call('POST', '/visits', { token: o.guard.token, org: o.orgId, body: walkIn({ at }) });
    expect(res.body.visit.inAt).toBe(at);
    const detail = await t.call('GET', `/visits/${res.body.visit.id}`, { token: o.guard.token, org: o.orgId });
    expect(detail.body.timeline.find((e: { type: string }) => e.type === 'checked_in').syncedAt).not.toBeNull();
    const future = await t.call('POST', '/visits', { token: o.guard.token, org: o.orgId, body: walkIn({ at: new Date(Date.now() + 3_600_000).toISOString() }) });
    expect(Date.parse(future.body.visit.inAt)).toBeLessThanOrEqual(Date.now());
  });
});

describe('watchlist and duplicates', () => {
  it('stops a match with 409 and an alert; a guard may override with a logged note; staff may not', async () => {
    const body = walkIn({}, { idType: 'cnic', idNumber: SEED_IDS.watchlisted });
    const idImageKey = await upload(imran, crescent, 'id_image');
    const stopped = await t.call('POST', '/visits', { token: imran, org: crescent, body: { ...body, idImageKey } });
    expect([stopped.status, stopped.body.code]).toEqual([409, 'watchlist_match']);
    const alerts = await sqlAs('owner', (c) => c.query("select count(*)::int as n from alerts where org_id = $1 and type = 'watchlist'", [crescent]));
    expect(alerts.rows[0].n).toBeGreaterThan(0);

    const staffKey = await upload(hamza, crescent, 'id_image');
    const staff = await t.call('POST', '/visits', { token: hamza, org: crescent, body: { ...body, idImageKey: staffKey, watchlistOverrideNote: 'Known contractor' } });
    expect([staff.status, staff.body.code]).toEqual([403, 'forbidden']);

    const byName = await t.call('POST', '/visits/check', { token: imran, org: crescent, body: { name: 'kashif m.', phone: '0300 0000000' } });
    expect(byName.body.watchlist).toEqual({ reason: 'Banned by management' });

    const ok = await t.call('POST', '/visits', { token: imran, org: crescent, body: { ...body, idImageKey, watchlistOverrideNote: 'Cleared by the duty manager' } });
    expect(ok.status).toBe(201);
    const audit = await sqlAs('owner', (c) => c.query("select summary from audit_log where org_id = $1 and action = 'watchlist.override' and target_id = $2", [crescent, ok.body.visit.id]));
    expect(audit.rows[0].summary).toContain('Cleared by the duty manager');
  });

  it('finds the same person already inside, by phone or by ID number', async () => {
    const byPhone = await t.call('POST', '/visits/check', { token: imran, org: crescent, body: { name: 'Someone', phone: '0300-1110001' } });
    expect(byPhone.body.duplicates.map((v: { visitor: { name: string } }) => v.visitor.name)).toContain('Rina Sari');
    const byId = await t.call('POST', '/visits/check', { token: imran, org: crescent, body: { name: 'Someone', phone: '1', idNumber: '3520212344821' } });
    expect(byId.body.duplicates.map((v: { visitor: { name: string } }) => v.visitor.name)).toContain('Rina Sari');
    const none = await t.call('POST', '/visits/check', { token: imran, org: crescent, body: { name: 'Nobody Here', phone: '+1 555 0100' } });
    expect(none.body).toEqual({ duplicates: [], watchlist: null });
  });
});

describe('check-in and check-out', () => {
  it('checks in the expected visitor once, then out once, with audit entries', async () => {
    const sana = SEED.visits.sana;
    const inRes = await t.call('POST', `/visits/${sana}/check-in`, { token: imran, org: crescent, body: { gate: SEED.sites.main } });
    expect([inRes.status, inRes.body.status]).toEqual([200, 'on_site']);
    const again = await t.call('POST', `/visits/${sana}/check-in`, { token: imran, org: crescent, body: {} });
    expect([again.status, again.body.code]).toEqual([409, 'already_checked_in']);
    const out = await t.call('POST', `/visits/${sana}/check-out`, { token: imran, org: crescent, body: {} });
    expect([out.status, out.body.status]).toEqual([200, 'left']);
    const outAgain = await t.call('POST', `/visits/${sana}/check-out`, { token: imran, org: crescent, body: {} });
    expect([outAgain.status, outAgain.body.code]).toEqual([409, 'already_checked_out']);
    const detail = await t.call('GET', `/visits/${sana}`, { token: imran, org: crescent });
    expect(detail.body.timeline.find((e: { type: string }) => e.type === 'checked_in').gateName).toBe('Main Gate');
    const audit = await sqlAs('owner', (c) => c.query('select action, type from audit_log where target_id = $1 order by at', [sana]));
    expect(audit.rows).toEqual([{ action: 'visit.checkin', type: 'passes' }, { action: 'visit.checkout', type: 'passes' }]);
  });

  it('two phones checking out at once: one wins, the other is told it is done', async () => {
    const o = await relaxedOrg();
    const v = (await t.call('POST', '/visits', { token: o.guard.token, org: o.orgId, body: walkIn() })).body.visit;
    const both = await Promise.all([1, 2].map(() => t.call('POST', `/visits/${v.id}/check-out`, { token: o.guard.token, org: o.orgId, body: {} })));
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(both.find((r) => r.status === 409)!.body.code).toBe('already_checked_out');
  });
});

describe('ID numbers and files', () => {
  it('reveals an ID with an audit entry; staff only for their own visitors', async () => {
    const reveal = await t.call('POST', `/visits/${SEED.visits.rina}/reveal-id`, { token: imran, org: crescent });
    expect(reveal.body).toEqual({ idNumber: SEED_IDS.rina });
    const own = await t.call('POST', `/visits/${SEED.visits.rina}/reveal-id`, { token: hamza, org: crescent });
    expect(own.status).toBe(200);
    const notOwn = await t.call('POST', `/visits/${SEED.visits.rina}/reveal-id`, { token: maryam, org: crescent });
    expect([notOwn.status, notOwn.body.code]).toEqual([403, 'forbidden']);
    const audit = await sqlAs('owner', (c) =>
      c.query("select count(*)::int as n from audit_log where action = 'id.view' and type = 'id_access' and target_id = $1", [SEED.visits.rina]),
    );
    expect(audit.rows[0].n).toBe(2);
    const detail = await t.call('GET', `/visits/${SEED.visits.rina}`, { token: sara, org: crescent });
    expect(detail.body.timeline.filter((e: { type: string }) => e.type === 'id_viewed')).toHaveLength(2);
  });

  it('serves files through 60-second signed URLs; ID images audited and limited like IDs', async () => {
    const o = await relaxedOrg();
    const idImageKey = await upload(o.guard.token, o.orgId, 'id_image');
    const res = await t.call('POST', '/visits', { token: o.guard.token, org: o.orgId, body: walkIn({ idImageKey }, { idType: 'passport', idNumber: 'AB1234567' }) });
    expect(res.status).toBe(201);

    const file = await t.call('GET', `/files/${encodeURIComponent(idImageKey)}`, { token: o.guard.token, org: o.orgId });
    expect(file.status).toBe(200);
    expect(file.body.expiresIn).toBe(60);
    expect(new URL(file.body.url).searchParams.get('X-Amz-Expires')).toBe('60');
    const got = await fetch(file.body.url);
    expect(Buffer.from(await got.arrayBuffer())).toEqual(PNG);

    const staff = await t.call('GET', `/files/${encodeURIComponent(idImageKey)}`, { token: o.staff.token, org: o.orgId });
    expect([staff.status, staff.body.code]).toEqual([403, 'forbidden']);
    const audit = await sqlAs('owner', (c) => c.query("select count(*)::int as n from audit_log where org_id = $1 and action = 'id.view'", [o.orgId]));
    expect(audit.rows[0].n).toBe(1);

    // Another organization: not found, not forbidden.
    const other = await relaxedOrg();
    const cross = await t.call('GET', `/files/${encodeURIComponent(idImageKey)}`, { token: other.admin.token, org: other.orgId });
    expect([cross.status, cross.body.code]).toEqual([404, 'not_found']);
    const junk = await t.call('GET', '/files/..%2Fsecret', { token: other.admin.token, org: other.orgId });
    expect(junk.status).toBe(404);
  });

  it('refuses a bad upload request', async () => {
    const bad = await t.call('POST', '/uploads/sign', { token: imran, org: crescent, body: { purpose: 'id_image', contentType: 'application/pdf' } });
    expect([bad.status, bad.body.code]).toEqual([400, 'validation']);
  });
});

describe('isolation between organizations', () => {
  it('another organization cannot read, check in or reveal a visit', async () => {
    const o = await relaxedOrg();
    for (const [method, path] of [
      ['GET', `/visits/${SEED.visits.rina}`],
      ['POST', `/visits/${SEED.visits.rina}/reveal-id`],
      ['POST', `/visits/${SEED.visits.rina}/check-out`],
    ] as const) {
      const res = await t.call(method, path, { token: o.admin.token, org: o.orgId, body: method === 'POST' ? {} : undefined });
      expect([res.status, res.body.code]).toEqual([404, 'not_found']);
    }
    const list = await t.call('GET', '/visits', { token: o.admin.token, org: o.orgId });
    expect(list.body.items).toEqual([]);
  });

  it('row-level security hides keys, uploads and counters of other organizations', async () => {
    const o = await relaxedOrg();
    await t.call('POST', '/visits', { token: o.guard.token, org: o.orgId, body: walkIn() });
    for (const table of ['org_keys', 'uploads', 'org_counters', 'visits', 'visitors', 'passes']) {
      const seen = await asTenant({ userId: o.admin.id, orgId: o.orgId }, (c) => c.query(`select distinct org_id from ${table}`));
      for (const r of seen.rows) expect(r.org_id).toBe(o.orgId);
    }
    // The app role cannot rewrite or delete keys.
    await expect(
      asTenant({ userId: o.admin.id, orgId: o.orgId }, (c) => c.query('delete from org_keys where org_id = $1', [o.orgId])),
    ).rejects.toMatchObject({ code: '42501' });
  });
});
