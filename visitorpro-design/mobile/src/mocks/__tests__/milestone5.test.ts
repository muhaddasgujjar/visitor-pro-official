import { db, resetDb } from '@/mocks/db';
import { pushTransport } from '@/mocks/push';

import { expectApiError, signInAs } from '../../../test/mockClient';

beforeEach(() => resetDb());
afterEach(() => (pushTransport.deliver = null));

const register = (client: Awaited<ReturnType<typeof signInAs>>, token: string) => client.devices.register({ token, platform: 'android' });
const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

describe('mock server: visitor requests', () => {
  it('lists waiting requests, soonest first, without the visitor phone', async () => {
    const client = await signInAs('hamza.ali');
    const list = await client.requests.list();
    expect(list.items.map((r) => r.visitorName)).toEqual(['Nadia Iqbal', 'Tariq Mehmood', 'Farhan Qadir']);
    expect(JSON.stringify(list)).not.toContain('+92 300 444');
    await expectApiError((await signInAs('imran.shah')).requests.list(), 'forbidden', 403);
  });

  it('approves: books the visit, issues a pass, messages the visitor and pushes to the gate', async () => {
    const hamza = await signInAs('hamza.ali');
    const imran = await signInAs('imran.shah');
    await register(imran, 'ExponentPushToken[gate-phone]');
    const r = await hamza.requests.decide('rq_nadia', { decision: 'approve' });
    expect(r).toMatchObject({ status: 'approved', decidedByName: 'Hamza Ali', reason: null, passNumber: expect.stringMatching(/^VP-/) });
    const visit = db.current.visits.find((v) => v.id === r.visitId)!;
    expect(visit).toMatchObject({ status: 'expected', hostName: 'Hamza Ali', visitor: { name: 'Nadia Iqbal' } });
    expect(db.current.messages.at(-1)).toMatchObject({ to: '+92 300 4440002', channel: 'whatsapp', text: expect.stringContaining(r.passNumber!) });
    expect(db.current.pushes.find((p) => p.userId === 'u_imran')).toMatchObject({ title: 'Request approved: Nadia Iqbal', data: { url: `/visit/${r.visitId}`, orgId: 'org_crescent' } });
    expect(db.current.audit[0]).toMatchObject({ action: 'request.approve', actorName: 'Hamza Ali' });
    await expectApiError(hamza.requests.decide('rq_nadia', { decision: 'decline', reason: 'x' }), 'conflict', 409);
  });

  it('declines only with a reason, and tells the visitor why', async () => {
    const hamza = await signInAs('hamza.ali');
    await expectApiError(hamza.requests.decide('rq_tariq', { decision: 'decline' }), 'validation', 400);
    const r = await hamza.requests.decide('rq_tariq', { decision: 'decline', reason: 'Host not available' });
    expect(r).toMatchObject({ status: 'declined', reason: 'Host not available', visitId: null });
    expect(db.current.messages.at(-1)?.text).toMatch(/declined: Host not available/);
    expect((await hamza.requests.list()).items.map((x) => x.id)).not.toContain('rq_tariq');
  });
});

describe('mock server: alerts', () => {
  it('keeps read state per member and counts each member’s unread alerts', async () => {
    const sara = await signInAs('sara.qureshi');
    const hamza = await signInAs('hamza.ali');
    const imran = await signInAs('imran.shah');
    expect(await sara.alerts.count()).toEqual({ unread: 2 });
    // The request alert is for members who decide requests.
    expect(await imran.alerts.count()).toEqual({ unread: 1 });
    await sara.alerts.markRead('al_1');
    expect(await sara.alerts.count()).toEqual({ unread: 1 });
    expect(await hamza.alerts.count()).toEqual({ unread: 2 });
    expect((await sara.alerts.list({ unread: true })).items.map((a) => a.id)).toEqual(['al_2']);
    expect((await sara.alerts.list()).items[0]).toMatchObject({ id: 'al_1', readAt: expect.any(String), target: { type: 'visit', id: 'v_bilal' } });
    await hamza.alerts.markAllRead();
    expect(await hamza.alerts.count()).toEqual({ unread: 0 });
    expect(await sara.alerts.count()).toEqual({ unread: 1 });
    expect((await hamza.visits.summary()).openAlerts).toBe(0);
    await expectApiError(imran.alerts.markRead('al_2'), 'not_found', 404);
  });

  it('raises the overstay alert once when a pass window ends with the visitor on site', async () => {
    const sara = await signInAs('sara.qureshi');
    await register(sara, 'ExponentPushToken[admin-phone]');
    db.current.passes.find((p) => p.visitId === 'v_rina')!.validTo = inHours(-0.1);
    const s = await sara.visits.summary();
    expect(s.overstay).toBe(2);
    const overstays = () => db.current.alerts.filter((a) => a.type === 'overstay' && a.targetId === 'v_rina');
    expect(overstays()).toHaveLength(1);
    expect(overstays()[0]).toMatchObject({ title: 'Rina Sari overstayed', target: { type: 'visit', id: 'v_rina' } });
    await sara.alerts.list();
    await sara.visits.list({ status: 'overstay' });
    expect(overstays()).toHaveLength(1);
    // Bilal's seeded overstay already had its alert.
    expect(db.current.alerts.filter((a) => a.targetId === 'v_bilal')).toHaveLength(1);
    expect(db.current.pushes.filter((p) => p.data.alertId === overstays()[0]!.id)).toHaveLength(1);
  });

  it('respects the organization’s overstay alert setting', async () => {
    const sara = await signInAs('sara.qureshi');
    db.current.settings.org_crescent!.overstayAlerts = false;
    db.current.passes.find((p) => p.visitId === 'v_rina')!.validTo = inHours(-0.1);
    await sara.visits.summary();
    expect(db.current.visits.find((v) => v.id === 'v_rina')?.status).toBe('overstay');
    expect(db.current.alerts.filter((a) => a.targetId === 'v_rina')).toHaveLength(0);
  });

  it('alerts security once when a watchlisted visitor’s pass is scanned', async () => {
    db.current.visits.find((v) => v.id === 'v_sana')!.visitor.name = 'Kashif M.';
    const imran = await signInAs('imran.shah');
    await imran.passes.scan({ token: 'qr.v_sana.signed', siteId: 'site_main' });
    await imran.passes.scan({ token: 'qr.v_sana.signed', siteId: 'site_main' });
    expect(db.current.alerts.filter((a) => a.type === 'watchlist' && a.targetId === 'v_sana')).toHaveLength(1);
  });

  it('registers one member per push token and removes it on sign-out', async () => {
    const sara = await signInAs('sara.qureshi');
    const hamza = await signInAs('hamza.ali');
    await register(sara, 'tok-1');
    await register(hamza, 'tok-1');
    expect(db.current.devices).toEqual([{ userId: 'u_hamza', token: 'tok-1', platform: 'android' }]);
    await hamza.devices.remove('tok-1');
    expect(db.current.devices).toEqual([]);
  });
});

describe('mock server: watchlist', () => {
  it('adds by name or ID with a reason, masks the ID and audits without the full number', async () => {
    const sara = await signInAs('sara.qureshi');
    const added = await sara.watchlist.add({ idNumber: '61101-7766554-3', reason: 'safety' });
    expect(added).toMatchObject({ name: null, idNumberMasked: expect.stringMatching(/6554-3$|554-3$|5543$/), reason: 'Safety incident', reasonCode: 'safety', createdByName: 'Sara Qureshi' });
    expect(JSON.stringify(added)).not.toContain('61101-7766554-3');
    const log = db.current.audit[0]!;
    expect(log).toMatchObject({ action: 'watchlist.add', type: 'admin', targetId: added.id });
    expect(log.summary).not.toContain('61101-7766554-3');
    await expectApiError(sara.watchlist.add({ name: 'Omar', reason: 'other' }), 'note_required', 400);
    expect((await sara.watchlist.add({ name: 'Omar Sheikh', reason: 'other', note: 'Threatened staff' })).reason).toBe('Threatened staff');
    await expectApiError(sara.watchlist.add({ reason: 'banned' }), 'validation', 400);

    await sara.watchlist.remove(added.id);
    expect(db.current.audit[0]).toMatchObject({ action: 'watchlist.remove', targetId: added.id });
    expect((await sara.watchlist.list()).items.map((w) => w.id)).not.toContain(added.id);
  });
});

describe('mock server: emergency', () => {
  it('shows the status to every member and lets only admins and guards start it', async () => {
    const hamza = await signInAs('hamza.ali');
    expect(await hamza.emergency.status()).toMatchObject({ active: false });
    await expectApiError(hamza.emergency.start(), 'forbidden', 403);
    const imran = await signInAs('imran.shah');
    const rc = await imran.emergency.start();
    expect(rc).toMatchObject({ startedByName: 'Imran Shah', endedAt: null });
    expect(rc.entries.map((e) => e.name).sort()).toEqual(['Bilal Ahmed', 'Rina Sari', 'Usman Tariq']);
    expect(await hamza.emergency.status()).toMatchObject({ active: true, accounted: 0, total: 3, startedByName: 'Imran Shah' });
    expect((await hamza.alerts.list()).items[0]).toMatchObject({ type: 'emergency', target: { type: 'emergency' } });
  });

  it('records who marked a person safe and when, keeping the newest mark', async () => {
    const imran = await signInAs('imran.shah');
    const hamza = await signInAs('hamza.ali');
    const { eventId } = await imran.emergency.start();
    const later = inHours(-0.01);
    let rc = await hamza.emergency.markSafe({ visitId: 'v_rina', safe: true, eventId, at: later });
    expect(rc.entries.find((e) => e.visitId === 'v_rina')).toMatchObject({ safe: true, markedByName: 'Hamza Ali', markedAt: later });
    // An older offline mark arriving late does not undo it.
    rc = await imran.emergency.markSafe({ visitId: 'v_rina', safe: false, eventId, at: inHours(-0.5) });
    expect(rc.entries.find((e) => e.visitId === 'v_rina')?.safe).toBe(true);
    await expectApiError(hamza.emergency.markSafe({ visitId: 'v_sana', safe: true, eventId }), 'not_found', 404);
  });

  it('alerts security, and ends with a summary; late marks are rejected', async () => {
    const imran = await signInAs('imran.shah');
    const sara = await signInAs('sara.qureshi');
    const { eventId } = await imran.emergency.start();
    await imran.emergency.markSafe({ visitId: 'v_usman', safe: true, eventId });
    await imran.emergency.alertSecurity();
    expect(db.current.alerts[0]).toMatchObject({ title: 'Security alerted', body: expect.stringContaining('2 not yet accounted for'), audience: 'emergency.start' });
    await expectApiError(imran.emergency.end(), 'forbidden', 403);
    const summary = await sara.emergency.end();
    expect(summary).toMatchObject({ accounted: 1, total: 3, endedByName: 'Sara Qureshi' });
    expect(summary.notAccounted.map((e) => e.name).sort()).toEqual(['Bilal Ahmed', 'Rina Sari']);
    expect(await sara.emergency.status()).toMatchObject({ active: false });
    await expectApiError(imran.emergency.markSafe({ visitId: 'v_rina', safe: true, eventId }), 'emergency_ended', 409);
    expect(db.current.audit[0]?.summary).toMatch(/1 of 3 accounted for/);
  });
});
