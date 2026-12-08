/** Vehicle and equipment passes (B5), against Postgres and the S3 store. */
import { randomUUID } from 'node:crypto';

import { Push } from '../src/alerts/push';
import { verifyQr } from '../src/keys/org-keys';
import { SEED, asTenant, expectPgError, freshOrg, sqlAs, startApp, type FreshOrg, type TestApp } from './helpers';

let t: TestApp;
const crescent = SEED.orgs.crescent;

beforeAll(async () => {
  t = await startApp();
});
afterAll(() => t.close());

type Who = { token: string; org: string };
const as = (o: FreshOrg, role: 'admin' | 'staff' | 'guard'): Who => ({ token: o[role].token, org: o.orgId });

const newPass = (extra: Record<string, unknown> = {}) => ({
  driverName: 'Asif Khan',
  driverCnic: '35202-5566778-1',
  phone: '+92 321 5550101',
  plate: 'lhr 6620',
  vehicleType: 'Truck',
  people: 3,
  helper: 'Naveed',
  purpose: 'Event setup',
  direction: 'in',
  items: [{ name: 'Speakers', qty: 4 }, { name: 'Cables', qty: 20 }],
  ...extra,
});

async function create(who: Who, extra: Record<string, unknown> = {}) {
  const res = await t.call('POST', '/equipment', { ...who, body: newPass(extra) });
  expect(res.status).toBe(201);
  return res.body as { id: string; number: string; qrToken: string; items: { id: string; name: string }[] };
}

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex');
async function upload(who: Who, purpose: string): Promise<string> {
  const res = await t.call('POST', '/uploads/sign', { ...who, body: { purpose, contentType: 'image/png' } });
  expect(res.status).toBe(201);
  await fetch(res.body.uploadUrl, { method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: PNG });
  return res.body.key as string;
}

describe('reading', () => {
  it('lists the seeded passes by tab, searches plates any way they are typed, and counts', async () => {
    const imran = (await t.signIn('imran.shah')).tokens.accessToken;
    const who = { token: imran, org: crescent };
    const out = await t.call('GET', '/equipment', { ...who, query: { tab: 'out' } });
    const eq1042 = out.body.items.find((e: { number: string }) => e.number === 'EQ-1042');
    expect(eq1042).toMatchObject({ visitId: SEED.visits.usman, visitName: 'Usman Tariq', plate: 'LHR-6620', driverIdMasked: '·····-·······-7781', status: 'out_on_site', createdByName: 'Imran Shah' });
    expect(eq1042.items.map((i: { name: string }) => i.name)).toEqual(['Speakers', 'Cables']);
    const issue = await t.call('GET', `/equipment/${SEED.equipment.eq1040}`, who);
    expect(issue.body).toMatchObject({ status: 'issue', note: '2 extension cords left at the hall', returns: [{ partial: false, vehicleChecks: [true, true, true], byName: 'Imran Shah' }] });

    for (const q of ['lea 5521', 'LEA5521', '5521', 'rashid', 'eq-1039']) {
      const found = await t.call('GET', '/equipment', { ...who, query: { q } });
      expect(found.body.items.map((e: { number: string }) => e.number)).toContain('EQ-1039');
    }
    const outbound = await t.call('GET', '/equipment', { ...who, query: { direction: 'out' } });
    for (const e of outbound.body.items) expect(e.direction).toBe('out');
    const counts = await t.call('GET', '/equipment/counts', who);
    expect(counts.body.out).toBeGreaterThanOrEqual(1);
    expect(counts.body.verified).toBeGreaterThanOrEqual(1);
    expect(counts.body.issues).toBeGreaterThanOrEqual(1);
    // Usman's check-out waits for his open equipment pass (UC-09).
    const checkOut = await t.call('POST', `/visits/${SEED.visits.usman}/check-out`, { ...who, body: {} });
    expect([checkOut.status, checkOut.body.code]).toEqual([409, 'equipment_open']);
  });
});

describe('issuing', () => {
  it('issues a numbered, signed pass with the CNIC protected and an audit entry', async () => {
    const o = await freshOrg(t);
    const first = await create(as(o, 'guard'));
    const second = await create(as(o, 'guard'), { direction: 'out' });
    expect([first.number, second.number]).toEqual(['EQ-1001', 'EQ-1002']);
    const d = await t.call('GET', `/equipment/${first.id}`, as(o, 'staff'));
    expect(d.body).toMatchObject({ plate: 'LHR-6620', driverIdMasked: '·····-·······-7781', people: 3, helper: 'Naveed', status: 'out_on_site', returns: [], closedAt: null, syncedAt: null });
    expect(JSON.stringify(d.body)).not.toContain('5566778');
    const keys = await t.call('GET', '/passes/keys', as(o, 'guard'));
    expect(verifyQr(first.qrToken, keys.body.keys[0].publicKey)).toMatchObject({ org: o.orgId, equipment: first.id });
    const stored = await sqlAs('owner', (c) => c.query('select driver_id_cipher, driver_id_hash from equipment_passes where id = $1', [first.id]));
    expect(stored.rows[0].driver_id_cipher.toString('utf8')).not.toContain('5566778');
    const audit = await sqlAs('owner', (c) => c.query("select summary from audit_log where org_id = $1 and action = 'equipment.issue' order by at", [o.orgId]));
    expect(audit.rows[0].summary).toBe('Ghulam issued equipment pass EQ-1001 for LHR-6620');
  });

  it('keeps the phone time of a pass made offline', async () => {
    const o = await freshOrg(t);
    const at = new Date(Date.now() - 20 * 60_000).toISOString();
    const res = await t.call('POST', '/equipment', { ...as(o, 'guard'), body: newPass({ at }) });
    expect(res.body.createdAt).toBe(at);
    expect(res.body.syncedAt).not.toBeNull();
  });

  it('refuses bad passes with the mock messages', async () => {
    const o = await freshOrg(t);
    for (const [extra, message] of [
      [{ driverName: 'A' }, 'Enter the driver name'],
      [{ driverCnic: '3520255667781' }, 'CNIC must look like 12345-1234567-1'],
      [{ phone: '12345' }, 'Enter the driver phone number'],
      [{ plate: 'AB' }, 'Enter the vehicle number, for example LEA-5521'],
      [{ purpose: '' }, 'Vehicle type and purpose are required'],
      [{ people: 21 }, 'People in the vehicle: 1 to 20'],
      [{ direction: 'up' }, 'Pick Bringing in or Taking out'],
      [{ items: [] }, 'Add at least one item with a quantity'],
      [{ items: [{ name: 'Boxes', qty: 1000 }] }, 'Each item needs a name and a quantity from 1 to 999'],
    ] as const) {
      const res = await t.call('POST', '/equipment', { ...as(o, 'guard'), body: newPass(extra) });
      expect([res.status, res.body.code, res.body.message]).toEqual([400, 'validation', message]);
    }
    const noVisit = await t.call('POST', '/equipment', { ...as(o, 'guard'), body: newPass({ visitId: randomUUID() }) });
    expect([noVisit.status, noVisit.body.message]).toEqual([404, 'Visit not found']);
    const staffCreates = await t.call('POST', '/equipment', { ...as(o, 'staff'), body: newPass() });
    expect(staffCreates.status).toBe(201); // equipment.create is full for staff
  });

  it('follows the photo policy: required needs two uploaded photos, off keeps none', async () => {
    const o = await freshOrg(t);
    await t.call('PATCH', `/orgs/${o.orgId}`, { ...as(o, 'admin'), body: { photoPolicy: 'required' } });
    const none = await t.call('POST', '/equipment', { ...as(o, 'guard'), body: newPass() });
    expect([none.status, none.body.code]).toEqual([400, 'equipment_photo_required']);
    const fake = await t.call('POST', '/equipment', { ...as(o, 'guard'), body: newPass({ entryPhotoKeys: [`equipment_entry/${randomUUID()}.png`, `equipment_entry/${randomUUID()}.png`] }) });
    expect([fake.status, fake.body.code]).toEqual([400, 'validation']);
    const keys = [await upload(as(o, 'guard'), 'equipment_entry'), await upload(as(o, 'guard'), 'equipment_entry')];
    const ok = await t.call('POST', '/equipment', { ...as(o, 'guard'), body: newPass({ entryPhotoKeys: keys }) });
    expect(ok.body.entryPhotoKeys).toEqual(keys);
    // A key is used once.
    const reused = await t.call('POST', '/equipment', { ...as(o, 'guard'), body: newPass({ entryPhotoKeys: keys }) });
    expect(reused.status).toBe(400);

    await t.call('PATCH', `/orgs/${o.orgId}`, { ...as(o, 'admin'), body: { photoPolicy: 'off' } });
    const off = await t.call('POST', '/equipment', { ...as(o, 'guard'), body: newPass({ entryPhotoKeys: ['whatever'] }) });
    expect([off.status, off.body.entryPhotoKeys]).toEqual([201, []]);
  });

  it('links to a visit that is not over', async () => {
    const o = await freshOrg(t);
    await t.call('PATCH', '/settings', { ...as(o, 'admin'), body: { requireIdScan: false } });
    const v = (await t.call('POST', '/visits', { ...as(o, 'guard'), body: { visitor: { name: 'Linked Visitor', phone: '+92 300 1234567' }, purpose: 'x', consent: true } })).body.visit;
    const linked = await t.call('POST', '/equipment', { ...as(o, 'guard'), body: newPass({ visitId: v.id }) });
    expect(linked.body).toMatchObject({ visitId: v.id, visitName: 'Linked Visitor' });
    const detail = await t.call('GET', `/visits/${v.id}`, as(o, 'guard'));
    expect(detail.body.openEquipment).toEqual({ id: linked.body.id, number: linked.body.number });
    // Close it so the visitor can leave, then a new pass for the finished visit is refused.
    await t.call('POST', `/equipment/${linked.body.id}/return-check`, { ...as(o, 'guard'), body: { items: linked.body.items.map((i: { id: string; qtyExpected: number }) => ({ itemId: i.id, qtyReturned: i.qtyExpected })), vehicleChecks: [true, true, true] } });
    await t.call('POST', `/visits/${v.id}/check-out`, { ...as(o, 'guard'), body: {} });
    const over = await t.call('POST', '/equipment', { ...as(o, 'guard'), body: newPass({ visitId: v.id }) });
    expect([over.status, over.body.code, over.body.message]).toEqual([409, 'conflict', 'This visit is over']);
  });
});

describe('return check and re-open', () => {
  it('records a partial return, then closes on the rest as Verified', async () => {
    const o = await freshOrg(t);
    const p = await create(as(o, 'guard'));
    const [speakers, cables] = [p.items[0]!, p.items[1]!];
    const partial = await t.call('POST', `/equipment/${p.id}/return-check`, {
      ...as(o, 'guard'), body: { items: [{ itemId: speakers.id, qtyReturned: 4 }, { itemId: cables.id, qtyReturned: 5 }], vehicleChecks: [true, true, true], partial: true },
    });
    expect(partial.body).toMatchObject({ status: 'out_on_site', items: [{ qtyReturned: 4 }, { qtyReturned: 5 }], returns: [{ partial: true }] });
    // Speakers are all back: the next check may leave them out.
    const rest = await t.call('POST', `/equipment/${p.id}/return-check`, { ...as(o, 'guard'), body: { items: [{ itemId: cables.id, qtyReturned: 15 }], vehicleChecks: [true, true, true], driverName: 'Other Driver' } });
    expect(rest.body).toMatchObject({ status: 'verified', note: null, items: [{ qtyReturned: 4 }, { qtyReturned: 20 }] });
    expect(rest.body.returns[1]).toMatchObject({ partial: false, driverName: 'Other Driver', counts: [{ itemId: speakers.id, qty: 0 }, { itemId: cables.id, qty: 15 }] });
    expect(rest.body.closedAt).not.toBeNull();
    const again = await t.call('POST', `/equipment/${p.id}/return-check`, { ...as(o, 'guard'), body: { items: [], vehicleChecks: [true, true, true] } });
    expect([again.status, again.body.code]).toEqual([409, 'conflict']);
    const audit = await sqlAs('owner', (c) => c.query("select action from audit_log where org_id = $1 and target_type = 'equipment' order by at", [o.orgId]));
    expect(audit.rows.map((r) => r.action)).toEqual(['equipment.issue', 'equipment.partial_return', 'equipment.return']);
  });

  it('refuses incomplete checks and bad partial returns', async () => {
    const o = await freshOrg(t);
    const p = await create(as(o, 'guard'));
    const [a, b] = [p.items[0]!, p.items[1]!];
    const check = (body: Record<string, unknown>) => t.call('POST', `/equipment/${p.id}/return-check`, { ...as(o, 'guard'), body });
    for (const [body, message] of [
      [{ items: [{ itemId: a.id, qtyReturned: 4 }], vehicleChecks: [true, true, true] }, 'Count every item'],
      [{ items: [{ itemId: a.id, qtyReturned: 4 }, { itemId: b.id, qtyReturned: 20 }], vehicleChecks: [true, true] }, 'Answer the three vehicle checks'],
      [{ items: [{ itemId: a.id, qtyReturned: 5 }, { itemId: b.id, qtyReturned: 1 }], vehicleChecks: [true, true, true], partial: true }, 'More came back than is still out: close the pass instead'],
      [{ items: [{ itemId: a.id, qtyReturned: 4 }, { itemId: b.id, qtyReturned: 20 }], vehicleChecks: [true, true, true], partial: true }, 'Everything is back: close the pass instead'],
      [{ items: [{ itemId: a.id, qtyReturned: 1 }, { itemId: b.id, qtyReturned: 1 }], vehicleChecks: [true, false, true], partial: true }, 'A failed vehicle check closes the pass as an issue'],
    ] as const) {
      const res = await check(body);
      expect([res.status, res.body.code, res.body.message]).toEqual([400, 'validation', message]);
    }
    const noNote = await check({ items: [{ itemId: a.id, qtyReturned: 4 }, { itemId: b.id, qtyReturned: 18 }], vehicleChecks: [true, true, true] });
    expect([noNote.status, noNote.body.code]).toEqual([400, 'note_required']);
    const closes = await check({ items: [{ itemId: a.id, qtyReturned: 4 }, { itemId: b.id, qtyReturned: 20 }], vehicleChecks: [true, true, true] });
    expect(closes.status).toBe(200);
    const staffVerify = await t.call('POST', `/equipment/${(await create(as(o, 'guard'))).id}/return-check`, { ...as(o, 'staff'), body: {} });
    expect([staffVerify.status, staffVerify.body.code]).toEqual([403, 'forbidden']);
  });

  it('a mismatch closes as Issue and alerts admins once, even after a re-open', async () => {
    const o = await freshOrg(t);
    const [adminPhone, guardPhone] = [`ExponentPushToken[${randomUUID()}]`, `ExponentPushToken[${randomUUID()}]`];
    await t.call('POST', '/devices', { token: o.admin.token, body: { token: adminPhone, platform: 'ios' } });
    await t.call('POST', '/devices', { token: o.guard.token, body: { token: guardPhone, platform: 'ios' } });
    const p = await create(as(o, 'guard'));
    const [a, b] = [p.items[0]!, p.items[1]!];
    const short = { items: [{ itemId: a.id, qtyReturned: 4 }, { itemId: b.id, qtyReturned: 18 }], vehicleChecks: [true, true, true], note: '2 cables missing' };
    const issue = await t.call('POST', `/equipment/${p.id}/return-check`, { ...as(o, 'guard'), body: short });
    expect(issue.body).toMatchObject({ status: 'issue', note: '2 cables missing' });
    const push = t.app.get(Push);
    expect(push.outbox.filter((x) => x.token === adminPhone).map((x) => x.title)).toEqual([`Equipment mismatch on ${p.number}`]);
    expect(push.outbox.filter((x) => x.token === guardPhone)).toEqual([]);

    const guardReopen = await t.call('POST', `/equipment/${p.id}/reopen`, { ...as(o, 'guard'), body: { reason: 'Found them' } });
    expect(guardReopen.status).toBe(403);
    const noReason = await t.call('POST', `/equipment/${p.id}/reopen`, { ...as(o, 'admin'), body: { reason: 'x' } });
    expect([noReason.status, noReason.body.code]).toEqual([400, 'note_required']);
    const reopened = await t.call('POST', `/equipment/${p.id}/reopen`, { ...as(o, 'admin'), body: { reason: 'Cables found in the hall' } });
    expect(reopened.body).toMatchObject({ status: 'out_on_site', closedAt: null });
    expect((await t.call('POST', `/equipment/${p.id}/reopen`, { ...as(o, 'admin'), body: { reason: 'Again please' } })).status).toBe(409);
    // The next check counts only what is still out (2 cables), and still short.
    await t.call('POST', `/equipment/${p.id}/return-check`, { ...as(o, 'guard'), body: { items: [{ itemId: b.id, qtyReturned: 1 }], vehicleChecks: [true, true, true], note: 'One still missing' } });
    const alerts = await sqlAs('owner', (c) => c.query("select count(*)::int as n from alerts where org_id = $1 and type = 'mismatch'", [o.orgId]));
    expect(alerts.rows[0].n).toBe(1);
  });

  it('needs a return photo when the policy requires one', async () => {
    const o = await freshOrg(t);
    const p = await create(as(o, 'guard'), { items: [{ name: 'Box', qty: 1 }] });
    await t.call('PATCH', `/orgs/${o.orgId}`, { ...as(o, 'admin'), body: { photoPolicy: 'required' } });
    const body = { items: [{ itemId: p.items[0]!.id, qtyReturned: 1 }], vehicleChecks: [true, true, true] };
    const none = await t.call('POST', `/equipment/${p.id}/return-check`, { ...as(o, 'guard'), body });
    expect([none.status, none.body.code]).toEqual([400, 'equipment_photo_required']);
    const key = await upload(as(o, 'guard'), 'equipment_return');
    const ok = await t.call('POST', `/equipment/${p.id}/return-check`, { ...as(o, 'guard'), body: { ...body, returnPhotoKey: key } });
    expect(ok.body).toMatchObject({ status: 'verified', returnPhotoKey: key, returns: [{ photoKey: key }] });
  });

  it('two guards checking at once: one closes it, the other is told', async () => {
    const o = await freshOrg(t);
    const p = await create(as(o, 'guard'), { items: [{ name: 'Box', qty: 1 }] });
    const body = { items: [{ itemId: p.items[0]!.id, qtyReturned: 1 }], vehicleChecks: [true, true, true] };
    const both = await Promise.all([o.guard, o.admin].map((x) => t.call('POST', `/equipment/${p.id}/return-check`, { token: x.token, org: o.orgId, body })));
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
  });
});

describe('driver ID and isolation', () => {
  it('reveals the driver CNIC with an audit entry; staff only on their own passes', async () => {
    const o = await freshOrg(t);
    const guards = await create(as(o, 'guard'));
    const staffs = await create(as(o, 'staff'));
    expect((await t.call('POST', `/equipment/${guards.id}/reveal-id`, as(o, 'guard'))).body).toEqual({ idNumber: '35202-5566778-1' });
    const notOwn = await t.call('POST', `/equipment/${guards.id}/reveal-id`, as(o, 'staff'));
    expect([notOwn.status, notOwn.body.code]).toEqual([403, 'forbidden']);
    expect((await t.call('POST', `/equipment/${staffs.id}/reveal-id`, as(o, 'staff'))).status).toBe(200);
    const audit = await sqlAs('owner', (c) => c.query("select type, summary from audit_log where org_id = $1 and action = 'id.view'", [o.orgId]));
    expect(audit.rows).toHaveLength(2);
    expect(audit.rows[0]).toMatchObject({ type: 'id_access', summary: `Ghulam viewed the driver ID on ${guards.number}` });
  });

  it('another organization cannot read, check, re-open or reveal; child rows cannot cross over', async () => {
    const o = await freshOrg(t);
    const p = await create(as(o, 'guard'));
    const other = await freshOrg(t);
    for (const [method, path, body] of [
      ['GET', `/equipment/${p.id}`, undefined],
      ['POST', `/equipment/${p.id}/return-check`, { items: [], vehicleChecks: [true, true, true] }],
      ['POST', `/equipment/${p.id}/reopen`, { reason: 'Not yours' }],
      ['POST', `/equipment/${p.id}/reveal-id`, undefined],
    ] as const) {
      const res = await t.call(method, path, { ...as(other, 'admin'), body });
      expect([res.status, res.body.code]).toEqual([404, 'not_found']);
    }
    expect((await t.call('GET', '/equipment/counts', as(other, 'admin'))).body).toEqual({ out: 0, verified: 0, issues: 0 });
    await asTenant({ userId: other.admin.id, orgId: other.orgId }, async (c) => {
      expect((await c.query('select id from equipment_items where pass_id = $1', [p.id])).rows).toEqual([]);
      // An item of this organization pointing at the other organization's pass: the composite key refuses it.
      await expectPgError(c.query("insert into equipment_items (org_id, pass_id, name, qty_expected) values ($1, $2, 'Sneaky', 1)", [other.orgId, p.id]), '23503');
    });
  });
});
