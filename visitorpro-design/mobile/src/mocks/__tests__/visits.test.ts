import { db, resetDb } from '@/mocks/db';

import { expectApiError, signInAs } from '../../../test/mockClient';

beforeEach(() => resetDb());

const walkIn = {
  visitor: { name: 'Zara Ahmed', phone: '+92 333 4445556', company: 'Delta Co', idType: 'cnic' as const, idNumber: '35202-3344556-7' },
  purpose: 'Meeting',
  consent: true,
  idImageKey: 'id/f1.jpg',
};

describe('mock server: visits for Milestone 3', () => {
  it('counts each filter for the current search', async () => {
    const client = await signInAs('hamza.ali');
    const all = await client.visits.counts();
    expect(all).toMatchObject({ on_site: 3, expected: 1, overstay: 1 });
    expect(all.all).toBe(all.on_site + all.expected + all.left);
    const searched = await client.visits.counts('nova');
    expect(searched).toEqual({ all: 3, on_site: 1, expected: 0, left: 2, overstay: 1 });
    const overstay = await client.visits.list({ status: 'overstay' });
    expect(overstay.items.map((v) => v.visitor.name)).toEqual(['Bilal Ahmed']);
  });

  it('searches by pass number', async () => {
    const client = await signInAs('hamza.ali');
    const found = await client.visits.list({ q: 'vp-0469' });
    expect(found.items.map((v) => v.visitor.name)).toEqual(['Usman Tariq']);
  });

  it('summarises the day for the home screen', async () => {
    const client = await signInAs('sara.qureshi');
    const s = await client.visits.summary();
    expect(s).toMatchObject({ onSite: 3, expected: 1, leftToday: 1, overstay: 1, capacity: 40, pendingRequests: 3, openAlerts: 2 });
    expect(s.staffOnDuty).toBe(4);
    expect(s.avgVisitMinutes).toBe(155);
    expect(s.recent[0]?.visitor.name).toBe('Rina Sari');
  });

  it('finds duplicates by phone or by ID number, without sending the number back', async () => {
    const client = await signInAs('hamza.ali');
    const byPhone = await client.visits.check({ name: 'R. Sari', phone: '+92 300 1110001' });
    expect(byPhone.duplicates.map((v) => v.id)).toEqual(['v_rina']);
    const byId = await client.visits.check({ name: 'Someone', phone: '+92 345 0000001', idType: 'cnic', idNumber: '35202-1234482-1' });
    expect(byId.duplicates.map((v) => v.id)).toEqual(['v_rina']);
    expect(JSON.stringify(byId)).not.toContain('35202-1234482-1');
    // A visitor who left on an earlier day is not a duplicate.
    const old = await client.visits.check({ name: 'Adeel Shah', phone: '+92 301 2220000' });
    expect(old.duplicates).toEqual([]);
    expect(byPhone.watchlist).toBeNull();
  });

  it('flags a watchlist match in the pre-check', async () => {
    const client = await signInAs('hamza.ali');
    const hit = await client.visits.check({ name: 'Visitor', phone: '+92 345 0000002', idType: 'cnic', idNumber: '35202-9988552-1' });
    expect(hit.watchlist).toEqual({ reason: 'Failed ID check' });
  });

  it('blocks a watchlist match; only a guard or admin may override, with a logged note', async () => {
    const blocked = { ...walkIn, visitor: { ...walkIn.visitor, name: 'Kashif M.' } };
    const staff = await signInAs('hamza.ali');
    await expectApiError(staff.visits.create(blocked), 'watchlist_match', 409);
    await expectApiError(staff.visits.create({ ...blocked, watchlistOverrideNote: 'Known contractor' }), 'forbidden', 403);
    const guard = await signInAs('imran.shah');
    const { visit } = await guard.visits.create({ ...blocked, watchlistOverrideNote: 'Cleared by security head' });
    const log = db.current.audit.find((a) => a.action === 'watchlist.override');
    expect(log?.summary).toBe('Imran let Kashif M. in despite a watchlist match: Cleared by security head');
    const detail = await guard.visits.get(visit.id);
    expect(detail.timeline.map((e) => e.type)).toContain('watchlist_override');
  });

  it('requires an ID photo when the ID policy is on, and a visitor photo when the photo policy requires it', async () => {
    const crescent = await signInAs('hamza.ali');
    const { idImageKey: _omit, ...noIdPhoto } = walkIn;
    await expectApiError(crescent.visits.create(noIdPhoto), 'id_required', 400);
    const { pass, visit } = await crescent.visits.create(walkIn);
    expect(visit.status).toBe('on_site');
    expect(pass.visitId).toBe(visit.id);
    const lakeview = await signInAs('sara.qureshi', 'org_lakeview');
    await expectApiError(lakeview.visits.create(walkIn), 'photo_required', 400);
    await lakeview.visits.create({ ...walkIn, photoKey: 'visitor_photo/p1.jpg' });
  });

  it('reveals an ID only through the audited endpoint, and limits staff to their own visitors', async () => {
    const guard = await signInAs('imran.shah');
    const before = db.current.audit.length;
    expect(await guard.visits.revealId('v_rina')).toEqual({ idNumber: '35202-1234482-1' });
    expect(db.current.audit.length).toBe(before + 1);
    expect(db.current.audit[0]).toMatchObject({ action: 'id.view', type: 'id_access', targetId: 'v_rina', summary: 'Imran viewed the ID of Rina Sari' });
    const detail = await guard.visits.get('v_rina');
    expect(detail.timeline.some((e) => e.type === 'id_viewed' && e.byName === 'Imran Shah')).toBe(true);
    // Hamza hosts Rina but not Bilal (Maryam's visitor).
    const staff = await signInAs('hamza.ali');
    await staff.visits.revealId('v_rina');
    await expectApiError(staff.visits.revealId('v_bilal'), 'forbidden', 403);
  });

  it('blocks check-out while an equipment pass for the visitor is open', async () => {
    const guard = await signInAs('imran.shah');
    expect((await guard.visits.get('v_usman')).openEquipment).toEqual({ id: 'eq_1', number: 'EQ-1042' });
    await expectApiError(guard.visits.checkOut('v_usman'), 'equipment_open', 409);
    await guard.equipment.returnCheck('eq_1', {
      items: [{ itemId: 'it_1', qtyReturned: 4 }, { itemId: 'it_2', qtyReturned: 20 }],
      vehicleChecks: [true, true, true],
    });
    expect((await guard.visits.checkOut('v_usman')).status).toBe('left');
  });

  it('checks an expected visitor in, then out, and keeps a timeline', async () => {
    const guard = await signInAs('imran.shah');
    await guard.visits.checkIn('v_sana');
    await guard.visits.checkOut('v_sana');
    const detail = await guard.visits.get('v_sana');
    expect(detail.status).toBe('left');
    expect(detail.timeline.map((e) => e.type)).toEqual(['registered', 'checked_in', 'checked_out']);
  });

  it('lists hosts for registration', async () => {
    const guard = await signInAs('imran.shah');
    const hosts = await guard.visits.hosts();
    expect(hosts.map((h) => h.name)).toEqual(['Hamza Ali', 'Maryam Noor', 'Sara Qureshi']);
  });
});
