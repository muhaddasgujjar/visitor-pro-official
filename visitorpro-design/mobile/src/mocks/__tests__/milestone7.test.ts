import type { DbVisit } from '@/mocks/db';
import { db, resetDb } from '@/mocks/db';
import { buildReport } from '@/mocks/handlers';

import { expectApiError, signInAs } from '../../../test/mockClient';

beforeEach(() => resetDb());

describe('mock server: team (Milestone 7)', () => {
  it('looks a username up for the add sheet: found, already a member, or no account', async () => {
    const sara = await signInAs('sara.qureshi');
    expect(await sara.members.lookup('@Ali.Raza')).toEqual({ username: 'ali.raza', name: 'Ali Raza', member: false });
    expect(await sara.members.lookup('hamza.ali')).toEqual({ username: 'hamza.ali', name: 'Hamza Ali', member: true });
    await expectApiError(sara.members.lookup('nobody.here'), 'not_found', 404);
    await expectApiError((await signInAs('hamza.ali')).members.lookup('ali.raza'), 'forbidden', 403);
  });

  it('adds by username with a role and site, and audits it', async () => {
    const sara = await signInAs('sara.qureshi');
    const m = await sara.members.add({ username: 'ali.raza', role: 'guard', siteId: 'site_gate2' });
    expect(m).toMatchObject({ username: 'ali.raza', role: 'guard', siteId: 'site_gate2', active: true });
    expect(db.current.audit[0]).toMatchObject({ action: 'member.add', type: 'admin', summary: 'Sara added Ali Raza to the team' });
    await expectApiError(sara.members.add({ username: 'ali.raza', role: 'staff' }), 'conflict', 409);
  });

  it('keeps the last admin: no demotion, no switching off, no removal', async () => {
    const sara = await signInAs('sara.qureshi');
    await expectApiError(sara.members.update('u_sara', { role: 'staff' }), 'last_admin', 409);
    await expectApiError(sara.members.update('u_sara', { active: false }), 'last_admin', 409);
    await expectApiError(sara.members.remove('u_sara'), 'last_admin', 409);
    // With a second admin, the first can step down.
    await sara.members.update('u_hamza', { role: 'admin' });
    expect(await sara.members.update('u_sara', { role: 'staff' })).toMatchObject({ role: 'staff' });
  });

  it('switching access off signs the person out and refuses their requests', async () => {
    const hamza = await signInAs('hamza.ali');
    await (await signInAs('sara.qureshi')).members.update('u_hamza', { active: false });
    // Their access token is revoked at once (the refresh then says member_disabled, tested in Milestone 2).
    await expectApiError(hamza.visits.summary(), 'unauthorized', 401);
    expect(db.current.audit[0]).toMatchObject({ action: 'member.update', summary: 'Sara changed access for Hamza Ali' });
  });

  it('makes a new join code: the old one stops working, the new one lets people ask to join', async () => {
    const sara = await signInAs('sara.qureshi');
    const { code } = await sara.orgs.newJoinCode('org_crescent');
    expect(code).toMatch(/^CTP-\d{4}$/);
    expect(code).not.toBe('CTP-4821');
    expect(db.current.audit[0]).toMatchObject({ action: 'org.code', type: 'admin' });
    const ali = await signInAs('ali.raza');
    await expectApiError(ali.orgs.join({ code: 'CTP-4821' }), 'invalid_code', 404);
    expect(await ali.orgs.join({ code })).toMatchObject({ status: 'pending', orgId: 'org_crescent' });
    await expectApiError((await signInAs('hamza.ali')).orgs.newJoinCode('org_crescent'), 'forbidden', 403);
  });
});

describe('mock server: revoke and resend a pass (Milestone 7)', () => {
  it('revokes with a reason: audited, shown on the pass, dropped from the gate list, and blocks the scan', async () => {
    const imran = await signInAs('imran.shah');
    const before = await imran.passes.gateList();
    expect(before.passes.some((p) => p.id === 'p_v_sana')).toBe(true);
    await expectApiError(imran.passes.revoke('p_v_sana', { reason: ' ' }), 'validation', 400);
    const pass = await imran.passes.revoke('p_v_sana', { reason: 'Host cancelled the interview' });
    expect(pass).toMatchObject({ status: 'revoked', revokedReason: 'Host cancelled the interview', revokedByName: 'Imran Shah', resendChannels: [] });
    expect(db.current.audit[0]).toMatchObject({ action: 'pass.revoke', type: 'passes', summary: 'Imran revoked pass VP-0472 of Sana Malik: Host cancelled the interview' });
    expect((await imran.passes.gateList()).passes.some((p) => p.id === 'p_v_sana')).toBe(false);
    expect(await imran.passes.scan({ token: 'qr.v_sana.signed', siteId: null })).toMatchObject({ result: 'blocked', blockedBy: 'revoked' });
    // A check-in queued offline before the revoke is rejected when it syncs.
    await expectApiError(imran.visits.checkIn('v_sana'), 'pass_revoked', 409);
    await expectApiError(imran.passes.revoke('p_v_sana', { reason: 'Again' }), 'conflict', 409);
  });

  it('lets staff revoke only the passes they issued', async () => {
    // Sana's pass was issued by Hamza.
    await expectApiError((await signInAs('maryam.noor')).passes.revoke('p_v_sana', { reason: 'Not mine' }), 'forbidden', 403);
    expect(await (await signInAs('hamza.ali')).passes.revoke('p_v_sana', { reason: 'Rescheduled' })).toMatchObject({ status: 'revoked' });
  });

  it('only an active pass can be revoked', async () => {
    await expectApiError((await signInAs('sara.qureshi')).passes.revoke('p_v_rina', { reason: 'Already inside' }), 'conflict', 409);
  });

  it('resends by the same channel or another, with SMS fallback, an audit entry and the message', async () => {
    const hamza = await signInAs('hamza.ali');
    const inTwoHours = new Date(Date.now() + 2 * 3_600_000).toISOString();
    const invite = await hamza.invites.create({ name: 'Omar Iqbal', phone: '+92 300 7770000', email: 'omar@example.com', purpose: 'Meeting', expectedAt: inTwoHours, channel: 'sms' });
    const detail = await hamza.passes.get(invite.pass.id);
    expect(detail).toMatchObject({ issuedById: 'u_hamza', resendChannels: ['whatsapp', 'sms', 'email'], deliveredVia: 'sms' });

    const byEmail = await hamza.passes.resend(invite.pass.id, { channel: 'email' });
    expect(byEmail).toMatchObject({ deliveredVia: 'email', pass: { deliveredVia: 'email' } });
    expect(db.current.messages.at(-1)).toMatchObject({ to: 'omar@example.com', channel: 'email', text: expect.stringContaining(invite.pass.number) });
    expect(db.current.audit[0]).toMatchObject({ action: 'pass.resend', summary: `Hamza resent pass ${invite.pass.number} to Omar Iqbal by email` });

    // This number ends in 0000: WhatsApp "fails" and the invite goes by SMS.
    expect((await hamza.passes.resend(invite.pass.id, { channel: 'whatsapp' })).deliveredVia).toBe('sms');
  });

  it('offers email only when the visitor gave one, and refuses passes already used', async () => {
    const hamza = await signInAs('hamza.ali');
    expect((await hamza.passes.get('p_v_sana')).resendChannels).toEqual(['whatsapp', 'sms']);
    await expectApiError(hamza.passes.resend('p_v_sana', { channel: 'email' }), 'validation', 400);
    await expectApiError(hamza.passes.resend('p_v_rina', { channel: 'sms' }), 'conflict', 409);
    expect(JSON.stringify(await hamza.visits.get('v_sana'))).not.toContain('"email"');
  });
});

describe('mock server: reports, audit and settings (Milestone 7)', () => {
  const now = new Date(2026, 11, 6, 15, 0);
  const at = (daysAgo: number, h: number) => new Date(2026, 11, 6 - daysAgo, h, 0).toISOString();
  const seedVisit = (id: string, inAt: string, outAt: string | null): DbVisit => ({
    ...db.current.visits.find((v) => v.id === 'v_hira')!,
    id,
    status: outAt ? 'left' : 'on_site',
    expectedAt: inAt,
    inAt,
    outAt,
  });

  beforeEach(() => {
    db.current.visits = [
      seedVisit('t1', at(0, 9), at(0, 10)),
      seedVisit('t2', at(0, 12), null),
      seedVisit('t3', at(0, 12), null),
      seedVisit('y1', at(1, 9), at(1, 11)),
      seedVisit('w1', at(3, 10), at(3, 12)),
      seedVisit('m1', at(20, 10), at(20, 11)),
    ];
    db.current.requests = [];
  });

  it('daily: today so far against yesterday, by two-hour slot', () => {
    const r = buildReport('org_crescent', 'daily', now);
    expect(r.totals).toEqual({ visitors: 3, checkedIn: 3, checkedOut: 1, pending: 0 });
    expect(r.previous).toEqual({ visitors: 1, checkedIn: 1, checkedOut: 1, pending: 0 });
    expect(r.traffic.map((b) => b.label)).toEqual(['8a', '10a', '12p', '2p', '4p', '6p', '8p', '10p']);
    expect(r.traffic.find((b) => b.label === '12p')!.count).toBe(2);
  });

  it('weekly: the last 7 days by weekday; monthly: the last 30 days in 6-day blocks', () => {
    const week = buildReport('org_crescent', 'weekly', now);
    expect(week.totals.visitors).toBe(5);
    expect(week.traffic).toHaveLength(7);
    expect(week.traffic.at(-1)).toEqual({ label: 'Sun', count: 3 });
    const month = buildReport('org_crescent', 'monthly', now);
    expect(month.totals.visitors).toBe(6);
    expect(month.traffic).toHaveLength(5);
    expect(month.traffic.reduce((n, b) => n + b.count, 0)).toBe(6);
  });

  it('reports and the audit log are for admins only; the audit export is CSV', async () => {
    const sara = await signInAs('sara.qureshi');
    expect((await sara.reports.get('weekly')).range).toBe('weekly');
    expect((await sara.reports.export('monthly')).url).toContain('monthly.pdf');
    const csv = await sara.audit.exportCsv('admin');
    expect(csv.split('\n')[0]).toBe('at,actor,action,type,target_type,target_id,summary');
    expect(csv).toContain('"Sara set ID image retention to 90 days"');
    expect(csv).not.toContain('Imran viewed the ID');
    const hamza = await signInAs('hamza.ali');
    await expectApiError(hamza.reports.get('daily'), 'forbidden', 403);
    await expectApiError(hamza.audit.list(), 'forbidden', 403);
  });

  it('audits every policy switch and the retention, and refuses odd retention periods', async () => {
    const sara = await signInAs('sara.qureshi');
    await sara.settings.update({ hostApproval: false });
    expect(db.current.audit[0]).toMatchObject({ action: 'settings.policy', summary: 'Sara turned off Host approval' });
    await sara.settings.update({ hostApproval: false });
    expect(db.current.audit[0]!.summary).toBe('Sara turned off Host approval');
    expect(db.current.audit.filter((a) => a.action === 'settings.policy')).toHaveLength(1);
    await sara.settings.update({ retentionDays: 30 });
    expect(db.current.orgs.find((o) => o.id === 'org_crescent')!.retentionDays).toBe(30);
    await expectApiError(sara.settings.update({ retentionDays: 60 as 30 }), 'validation', 400);
    await expectApiError((await signInAs('hamza.ali')).settings.update({ consent: false }), 'forbidden', 403);
  });
});
