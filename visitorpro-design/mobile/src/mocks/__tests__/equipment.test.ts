import type { CreateEquipmentInput, EquipmentPass } from '@/api/schema';
import { decryptId, hashId } from '@/mocks/crypto';
import { db, resetDb } from '@/mocks/db';
import { endOfDayAfter } from '@/mocks/handlers';

import { expectApiError, signInAs } from '../../../test/mockClient';

beforeEach(() => resetDb());

type Client = Awaited<ReturnType<typeof signInAs>>;

const input = (over: Partial<CreateEquipmentInput> = {}): CreateEquipmentInput => ({
  driverName: 'Waqas Butt',
  driverCnic: '35201-1234567-3',
  phone: '0300 1234567',
  plate: 'lea 5521',
  vehicleType: 'Truck',
  people: 2,
  helper: 'Saleem',
  purpose: 'Event setup',
  direction: 'in',
  items: [
    { name: 'Chairs', qty: 40 },
    { name: 'Tables', qty: 8 },
  ],
  ...over,
});

const setPolicy = (policy: 'off' | 'optional' | 'required') => {
  const org = db.current.orgs.find((o) => o.id === 'org_crescent')!;
  org.photoPolicy = policy;
  db.current.settings.org_crescent!.photoPolicy = policy;
};

const allBack = (p: EquipmentPass) => p.items.map((i) => ({ itemId: i.id, qtyReturned: i.qtyExpected - (i.qtyReturned ?? 0) }));
const ok: [boolean, boolean, boolean] = [true, true, true];

describe('mock server: equipment passes', () => {
  it('creates a pass: plate normalized, CNIC stored encrypted with a hash and returned masked only', async () => {
    const guard = await signInAs('imran.shah');
    const p = await guard.equipment.create(input());
    expect(p).toMatchObject({ plate: 'LEA-5521', driverIdMasked: '·····-·······-5673', status: 'out_on_site', createdByName: 'Imran Shah', number: 'EQ-1043' });
    expect(p.items.map((i) => [i.name, i.qtyExpected, i.qtyReturned])).toEqual([
      ['Chairs', 40, null],
      ['Tables', 8, null],
    ]);
    expect(JSON.stringify(p)).not.toContain('1234567-3');
    const stored = db.current.equipment.find((e) => e.id === p.id)!;
    expect(stored.driverIdCipher).toMatch(/^enc:v1:/);
    expect(stored.driverIdCipher).not.toContain('35201');
    expect(decryptId('org_crescent', stored.driverIdCipher)).toBe('35201-1234567-3');
    expect(stored.driverIdHash).toBe(hashId('org_crescent', '3520112345673'));
    expect(db.current.audit[0]).toMatchObject({ action: 'equipment.issue', targetId: p.id });
  });

  it('validates the driver, CNIC, plate, people and items', async () => {
    const guard = await signInAs('imran.shah');
    await expectApiError(guard.equipment.create(input({ driverCnic: '3520112345673' })), 'validation', 400);
    await expectApiError(guard.equipment.create(input({ plate: 'AB' })), 'validation', 400);
    await expectApiError(guard.equipment.create(input({ phone: '123' })), 'validation', 400);
    await expectApiError(guard.equipment.create(input({ items: [] })), 'validation', 400);
    await expectApiError(guard.equipment.create(input({ items: [{ name: 'Chairs', qty: 0 }] })), 'validation', 400);
    await expectApiError(guard.equipment.create(input({ people: 0 })), 'validation', 400);
  });

  it('staff can create but not verify; only admins re-open', async () => {
    const staff = await signInAs('hamza.ali');
    const p = await staff.equipment.create(input());
    await expectApiError(staff.equipment.returnCheck(p.id, { items: allBack(p), vehicleChecks: ok }), 'forbidden', 403);
    const guard = await signInAs('imran.shah');
    const closed = await guard.equipment.returnCheck(p.id, { items: allBack(p), vehicleChecks: ok });
    expect(closed.status).toBe('verified');
    await expectApiError(guard.equipment.reopen(p.id, { reason: 'Counted wrong' }), 'forbidden', 403);
    await expectApiError(staff.equipment.reopen(p.id, { reason: 'Counted wrong' }), 'forbidden', 403);
    const admin = await signInAs('sara.qureshi');
    await expectApiError(admin.equipment.reopen(p.id, { reason: '' }), 'note_required', 400);
    const reopened = await admin.equipment.reopen(p.id, { reason: 'Counted wrong' });
    expect(reopened).toMatchObject({ status: 'out_on_site', closedAt: null });
    expect(db.current.audit[0]).toMatchObject({ action: 'equipment.reopen', actorName: 'Sara Qureshi', summary: expect.stringContaining('Counted wrong') });
    await expectApiError(admin.equipment.reopen(p.id, { reason: 'again' }), 'conflict', 409);
  });

  it('photo policy gates entry and return: off drops photos, optional allows none, required needs them', async () => {
    const guard = await signInAs('imran.shah');
    setPolicy('required');
    await expectApiError(guard.equipment.create(input({ entryPhotoKeys: ['k1'] })), 'equipment_photo_required', 400);
    const p = await guard.equipment.create(input({ entryPhotoKeys: ['k1', 'k2'] }));
    expect(p.entryPhotoKeys).toEqual(['k1', 'k2']);
    await expectApiError(guard.equipment.returnCheck(p.id, { items: allBack(p), vehicleChecks: ok }), 'equipment_photo_required', 400);
    expect((await guard.equipment.returnCheck(p.id, { items: allBack(p), vehicleChecks: ok, returnPhotoKey: 'k3' })).returnPhotoKey).toBe('k3');

    setPolicy('optional');
    const q = await guard.equipment.create(input());
    expect(q.entryPhotoKeys).toEqual([]);
    expect((await guard.equipment.returnCheck(q.id, { items: allBack(q), vehicleChecks: ok })).status).toBe('verified');

    setPolicy('off');
    const r = await guard.equipment.create(input({ entryPhotoKeys: ['k1', 'k2'] }));
    expect(r.entryPhotoKeys).toEqual([]);
    expect((await guard.equipment.returnCheck(r.id, { items: allBack(r), vehicleChecks: ok, returnPhotoKey: 'k3' })).returnPhotoKey).toBeNull();
  });

  it('a mismatch needs a note, closes as Issue and alerts admins once', async () => {
    const guard = await signInAs('imran.shah');
    const p = await guard.equipment.create(input());
    const short = [
      { itemId: p.items[0]!.id, qtyReturned: 38 },
      { itemId: p.items[1]!.id, qtyReturned: 8 },
    ];
    await expectApiError(guard.equipment.returnCheck(p.id, { items: short, vehicleChecks: ok }), 'note_required', 400);
    const closed = await guard.equipment.returnCheck(p.id, { items: short, vehicleChecks: ok, note: '2 chairs left at the hall' });
    expect(closed).toMatchObject({ status: 'issue', note: '2 chairs left at the hall' });
    expect(closed.items[0]!.qtyReturned).toBe(38);
    const mismatch = () => db.current.alerts.filter((a) => a.type === 'mismatch' && a.targetId === p.id);
    expect(mismatch()).toHaveLength(1);
    // Routed to admins (re-open is admin only), not to the guard who closed it.
    const admin = await signInAs('sara.qureshi');
    expect((await admin.alerts.list()).items.some((a) => a.targetId === p.id)).toBe(true);
    expect((await guard.alerts.list()).items.some((a) => a.targetId === p.id)).toBe(false);

    // Re-opened and closed short again: still one alert.
    await admin.equipment.reopen(p.id, { reason: 'Recount' });
    await guard.equipment.returnCheck(p.id, { items: [{ itemId: p.items[0]!.id, qtyReturned: 1 }, { itemId: p.items[1]!.id, qtyReturned: 0 }], vehicleChecks: ok, note: 'still one short' });
    expect(mismatch()).toHaveLength(1);
  });

  it('a failed vehicle check is an Issue even when the counts match', async () => {
    const guard = await signInAs('imran.shah');
    const p = await guard.equipment.create(input());
    await expectApiError(guard.equipment.returnCheck(p.id, { items: allBack(p), vehicleChecks: [true, false, true] }), 'note_required', 400);
    const closed = await guard.equipment.returnCheck(p.id, { items: allBack(p), vehicleChecks: [true, false, true], note: 'Different driver', driverName: 'Kashif' });
    expect(closed).toMatchObject({ status: 'issue', driverName: 'Waqas Butt' });
    expect(closed.returns[0]).toMatchObject({ driverName: 'Kashif', partial: false });
  });

  it('a partial return keeps the pass open with the remaining items, then closes on the rest', async () => {
    const guard = await signInAs('imran.shah');
    const p = await guard.equipment.create(input());
    const [chairs, tables] = p.items;
    const part = await guard.equipment.returnCheck(p.id, { items: [{ itemId: chairs!.id, qtyReturned: 30 }, { itemId: tables!.id, qtyReturned: 8 }], vehicleChecks: ok, partial: true });
    expect(part.status).toBe('out_on_site');
    expect(part.items.map((i) => i.qtyReturned)).toEqual([30, 8]);
    expect(part.returns).toHaveLength(1);
    // More than is still out cannot be a partial return.
    await expectApiError(guard.equipment.returnCheck(p.id, { items: [{ itemId: chairs!.id, qtyReturned: 11 }], vehicleChecks: ok, partial: true }), 'validation', 400);
    // Tables are all back: the rest counts only what is still out.
    const done = await guard.equipment.returnCheck(p.id, { items: allBack(part), vehicleChecks: ok });
    expect(done).toMatchObject({ status: 'verified' });
    expect(done.items.map((i) => i.qtyReturned)).toEqual([40, 8]);
    expect(done.returns).toHaveLength(2);
    await expectApiError(guard.equipment.returnCheck(p.id, { items: allBack(done), vehicleChecks: ok }), 'conflict', 409);
  });

  it('lists by tab with counts, and searches plate (any spacing), driver or number', async () => {
    const guard = await signInAs('imran.shah');
    expect(await guard.equipment.counts()).toEqual({ out: 1, verified: 1, issues: 1 });
    expect((await guard.equipment.list({ tab: 'out' })).items.map((e) => e.number)).toEqual(['EQ-1042']);
    expect((await guard.equipment.list({ q: 'lea5521' })).items.map((e) => e.number)).toEqual(['EQ-1039']);
    expect((await guard.equipment.list({ q: 'zeeshan' })).items.map((e) => e.number)).toEqual(['EQ-1040']);
    expect((await guard.equipment.list({ q: 'eq-1042' })).items.map((e) => e.number)).toEqual(['EQ-1042']);
    expect((await guard.equipment.list({ direction: 'out' })).items.map((e) => e.number)).toEqual(['EQ-1040']);
    expect(await guard.equipment.counts('asif')).toEqual({ out: 1, verified: 0, issues: 0 });
    const page = await guard.equipment.list({ limit: 2 });
    expect(page.items).toHaveLength(2);
    expect(page.nextCursor).not.toBeNull();
    expect(JSON.stringify(await guard.equipment.list())).not.toMatch(/driverIdCipher|driverIdHash|5566778/);
  });

  it('reveals the driver ID only through the audited endpoint; staff only on their own passes', async () => {
    const guard = await signInAs('imran.shah');
    expect((await guard.equipment.revealDriverId('eq_1')).idNumber).toBe('35202-5566778-1');
    expect(db.current.audit[0]).toMatchObject({ action: 'id.view', type: 'id_access', targetType: 'equipment', targetId: 'eq_1' });
    const staff = await signInAs('maryam.noor');
    await expectApiError(staff.equipment.revealDriverId('eq_2'), 'forbidden', 403);
    const own = await staff.equipment.create(input());
    expect((await staff.equipment.revealDriverId(own.id)).idNumber).toBe('35201-1234567-3');
  });

  it('links the pass and the visit both ways, and the open pass blocks check-out', async () => {
    const guard = await signInAs('imran.shah');
    const visit = await guard.visits.get('v_usman');
    expect(visit.equipment).toEqual([{ id: 'eq_1', number: 'EQ-1042', status: 'out_on_site' }]);
    expect((await guard.equipment.get('eq_1')).visitId).toBe('v_usman');
    await expectApiError(guard.visits.checkOut('v_usman', {}), 'equipment_open', 409);
    const eq = await guard.equipment.get('eq_1');
    await guard.equipment.returnCheck('eq_1', { items: allBack(eq), vehicleChecks: ok });
    expect((await guard.visits.get('v_usman')).equipment[0]!.status).toBe('verified');
    expect((await guard.visits.checkOut('v_usman', {})).status).toBe('left');

    const created = await guard.equipment.create(input({ visitId: 'v_sana' }));
    expect(created).toMatchObject({ visitId: 'v_sana', visitName: 'Sana Malik' });
    await expectApiError(guard.equipment.create(input({ visitId: 'v_nope' })), 'not_found', 404);
  });

  it('flags a pass still out after the end-of-day time, with one alert', async () => {
    const guard = await signInAs('imran.shah');
    const eq = db.current.equipment.find((e) => e.id === 'eq_1')!;
    db.current.settings.org_crescent!.endOfDay = '20:00';
    // Issued yesterday morning: yesterday's 20:00 has passed.
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    yesterday.setHours(9, 0, 0, 0);
    eq.createdAt = yesterday.toISOString();
    const flagged = await guard.equipment.get('eq_1');
    expect(flagged.endOfDayFlaggedAt).not.toBeNull();
    await guard.equipment.list();
    await guard.visits.list();
    const alerts = db.current.alerts.filter((a) => a.type === 'unreturned' && a.targetId === 'eq_1');
    expect(alerts).toHaveLength(1);
    expect((await guard.alerts.list()).items.find((a) => a.targetId === 'eq_1')).toMatchObject({ type: 'unreturned', title: 'EQ-1042 still out after end of day' });
    // Staff cannot verify, so they are not alerted.
    expect((await (await signInAs('hamza.ali')).alerts.list()).items.some((a) => a.type === 'unreturned')).toBe(false);
  });

  it('computes the end-of-day deadline for the day the pass was issued', () => {
    const morning = new Date(2026, 11, 6, 9, 0).toISOString();
    expect(endOfDayAfter(morning, '20:00')).toEqual(new Date(2026, 11, 6, 20, 0));
    const lateNight = new Date(2026, 11, 6, 21, 30).toISOString();
    expect(endOfDayAfter(lateNight, '20:00')).toEqual(new Date(2026, 11, 7, 20, 0));
  });

  it('keeps offline local times and records the sync time', async () => {
    const guard = await signInAs('imran.shah');
    const at = new Date(Date.now() - 600_000).toISOString();
    const p = await guard.equipment.create(input({ at }));
    expect(p.createdAt).toBe(at);
    expect(p.syncedAt).not.toBeNull();
    const closed = await guard.equipment.returnCheck(p.id, { items: allBack(p), vehicleChecks: ok, at });
    expect(closed.returns[0]).toMatchObject({ at, syncedAt: expect.any(String) });
  });

  it('a retried create with the same idempotency key does not issue twice', async () => {
    const guard: Client = await signInAs('imran.shah');
    const a = await guard.equipment.create(input(), { idempotencyKey: 'eq-key-1' });
    const b = await guard.equipment.create(input(), { idempotencyKey: 'eq-key-1' });
    expect(b.id).toBe(a.id);
    expect(db.current.equipment.filter((e) => e.plate === 'LEA-5521')).toHaveLength(2);
  });

  it('photo policy and end of day changes are admin only and audited', async () => {
    const admin = await signInAs('sara.qureshi');
    const s = await admin.settings.update({ photoPolicy: 'required' });
    expect(s.photoPolicy).toBe('required');
    expect(db.current.audit[0]).toMatchObject({ action: 'settings.photo_policy', summary: 'Sara set the photo policy to required' });
    await admin.settings.update({ photoPolicy: 'required' });
    expect(db.current.audit.filter((a) => a.action === 'settings.photo_policy')).toHaveLength(1);
    await admin.settings.update({ endOfDay: '19:30' });
    expect(db.current.audit[0]).toMatchObject({ action: 'settings.end_of_day' });
    await expectApiError(admin.settings.update({ endOfDay: '25:00' }), 'validation', 400);
    await expectApiError((await signInAs('imran.shah')).settings.update({ photoPolicy: 'off' }), 'forbidden', 403);
  });

  it('stores scenario answers on a new visit', async () => {
    db.current.settings.org_crescent!.requireIdScan = false;
    const guard = await signInAs('imran.shah');
    const r = await guard.visits.create({ visitor: { name: 'Ali Raza', phone: '0300 7654321' }, purpose: 'Interview', scenario: 'o1', scenarioDetails: { 'Position applied for': 'QA engineer', Empty: ' ' }, consent: true, hostId: 'u_hamza' });
    expect(db.current.visits.find((v) => v.id === r.visit.id)?.scenarioDetails).toEqual({ 'Position applied for': 'QA engineer' });
  });
});
