import { sha256Hex } from '@/lib/sha256';
import { db, resetDb } from '@/mocks/db';

import { expectApiError, signInAs } from '../../../test/mockClient';

beforeEach(() => resetDb());

const pass = (visitId: string) => db.current.passes.find((p) => p.visitId === visitId)!;
const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
const invite = { name: 'Nadia Iqbal', phone: '+92 321 5556667', purpose: 'Meeting', channel: 'whatsapp' as const };

describe('mock server: passes for Milestone 4', () => {
  it('lists passes with who they are for, filters by effective status and counts each filter', async () => {
    const client = await signInAs('hamza.ali');
    const active = await client.passes.list({ status: 'active' });
    expect(active.items.map((p) => [p.number, p.visitorName, p.hostName, p.visitStatus])).toEqual([['VP-0472', 'Sana Malik', 'Hamza Ali', 'expected']]);
    // Bilal's window ended: his pass reads expired.
    expect((await client.passes.list({ status: 'expired' })).items.map((p) => p.visitorName)).toEqual(['Bilal Ahmed']);
    const counts = await client.passes.counts();
    expect(counts).toMatchObject({ active: 1, expired: 1, revoked: 0 });
    expect(counts.all).toBe(counts.active + counts.used + counts.expired + counts.revoked);
    expect(await client.passes.counts('vp-0471')).toMatchObject({ all: 1, used: 1 });
    expect((await client.passes.list({ q: 'orbit' })).items.map((p) => p.number)).toContain('VP-0472');
  });

  it('returns a pass with its site and purpose, never the one-time code', async () => {
    const client = await signInAs('hamza.ali');
    const detail = await client.passes.get('p_v_sana');
    expect(detail).toMatchObject({ number: 'VP-0472', siteName: 'Main Gate', purpose: 'Interview', deliveredVia: null, visitorName: 'Sana Malik' });
    expect(JSON.stringify(detail)).not.toContain(pass('v_sana').oneTimeCode);
    await expectApiError(client.passes.get('p_nope'), 'not_found', 404);
  });

  it('gives the gate phone hashed tokens of passes still in use, and no ID data', async () => {
    const client = await signInAs('imran.shah');
    const list = await client.passes.gateList();
    expect(list.passes.map((p) => p.visitorName).sort()).toEqual(['Bilal Ahmed', 'Rina Sari', 'Sana Malik', 'Usman Tariq']);
    const sana = list.passes.find((p) => p.visitId === 'v_sana')!;
    expect(sana.tokenHash).toBe(sha256Hex('qr.v_sana.signed'));
    const raw = JSON.stringify(list);
    expect(raw).not.toContain('qr.v_sana.signed');
    expect(raw).not.toMatch(/\d{5}-\d{7}-\d/);
  });

  it('applies the scan rules in order', async () => {
    const client = await signInAs('imran.shah');
    const scan = (token: string, siteId: string | null = 'site_main') => client.passes.scan({ token, siteId });
    expect(await scan('qr.v_sana.signed')).toMatchObject({ result: 'valid', action: 'check_in', visit: { visitor: { name: 'Sana Malik' } } });
    expect(await scan('qr.v_rina.signed')).toMatchObject({ result: 'valid', action: 'check_out' });
    // A member who works at every site is never at the wrong one.
    expect((await scan('qr.v_sana.signed', null)).result).toBe('valid');
    pass('v_sana').validTo = inHours(-1);
    expect((await scan('qr.v_sana.signed')).result).toBe('expired');
    pass('v_sana').validTo = inHours(12);
    pass('v_sana').validFrom = inHours(3);
    expect((await scan('qr.v_sana.signed')).result).toBe('not_yet_valid');
    pass('v_sana').validFrom = inHours(1.5); // within the early-arrival grace
    expect((await scan('qr.v_sana.signed')).result).toBe('valid');
    pass('v_sana').status = 'revoked';
    expect(await scan('qr.v_sana.signed')).toMatchObject({ result: 'blocked', blockedBy: 'revoked', action: null });
    pass('v_sana').status = 'active';
    db.current.visits.find((v) => v.id === 'v_sana')!.visitor.name = 'Kashif M.';
    expect(await scan('qr.v_sana.signed')).toMatchObject({ result: 'blocked', blockedBy: 'watchlist' });
  });

  it('finds a pass by pass number or one-time code; the code stops working once used', async () => {
    const client = await signInAs('imran.shah');
    const code = pass('v_sana').oneTimeCode;
    expect(await client.passes.lookupCode({ code, siteId: 'site_main' })).toMatchObject({ result: 'valid', action: 'check_in' });
    // Looking up is not using: the same code still works until the check-in.
    expect((await client.passes.lookupCode({ code, siteId: 'site_main' })).result).toBe('valid');
    await client.visits.checkIn('v_sana', { gate: 'site_main' });
    expect((await client.passes.lookupCode({ code, siteId: 'site_main' })).result).toBe('used');
    expect(await client.passes.lookupCode({ code: 'vp-0472', siteId: 'site_main' })).toMatchObject({ result: 'valid', action: 'check_out' });
    expect((await client.passes.lookupCode({ code: '000000', siteId: 'site_main' })).result).toBe('not_found');
  });

  it('records the gate of a check-in and a check-out on the timeline', async () => {
    const client = await signInAs('kamran.butt');
    await client.visits.checkIn('v_sana', { gate: 'site_gate2' });
    await client.visits.checkOut('v_sana', { gate: 'nowhere' });
    const timeline = (await client.visits.get('v_sana')).timeline;
    expect(timeline.find((e) => e.type === 'checked_in')?.gateName).toBe('Gate 2');
    expect(timeline.find((e) => e.type === 'checked_out')?.gateName).toBeNull();
  });
});

describe('mock server: pre-booking', () => {
  it('books a visitor for a day and time and issues a pass for that window', async () => {
    const client = await signInAs('hamza.ali');
    const at = inHours(26);
    const r = await client.invites.create({ ...invite, expectedAt: at });
    expect(r.visit).toMatchObject({ status: 'expected', expectedAt: at, hostName: 'Hamza Ali', siteId: 'site_main' });
    expect(r.pass.validFrom).toBe(at);
    expect(r.deliveredVia).toBe('whatsapp');
    expect((await client.passes.get(r.pass.id)).deliveredVia).toBe('whatsapp');
    // Tomorrow's visitor is not let in today.
    expect((await client.passes.scan({ token: r.pass.qrToken, siteId: 'site_main' })).result).toBe('not_yet_valid');
  });

  it('falls back to SMS when WhatsApp fails', async () => {
    const client = await signInAs('hamza.ali');
    const r = await client.invites.create({ ...invite, phone: '+92 321 5550000', expectedAt: inHours(2) });
    expect(r.deliveredVia).toBe('sms');
  });

  it('checks the time, the email channel and the host', async () => {
    const hamza = await signInAs('hamza.ali');
    await expectApiError(hamza.invites.create({ ...invite, expectedAt: inHours(-1) }), 'validation', 400);
    await expectApiError(hamza.invites.create({ ...invite, expectedAt: inHours(24 * 40) }), 'validation', 400);
    await expectApiError(hamza.invites.create({ ...invite, channel: 'email', expectedAt: inHours(2) }), 'validation', 400);
    await expectApiError(hamza.invites.create({ ...invite, channel: 'email', email: 'not-an-email', expectedAt: inHours(2) }), 'validation', 400);
    expect((await hamza.invites.create({ ...invite, channel: 'email', email: 'nadia@pinelabs.pk', expectedAt: inHours(2) })).deliveredVia).toBe('email');
    // A guard may pre-book (permission map) but is not a host: the guard picks one.
    const guard = await signInAs('imran.shah');
    await expectApiError(guard.invites.create({ ...invite, expectedAt: inHours(2) }), 'validation', 400);
    await expectApiError(guard.invites.create({ ...invite, hostId: 'u_imran', expectedAt: inHours(2) }), 'validation', 400);
    expect((await guard.invites.create({ ...invite, hostId: 'u_maryam', expectedAt: inHours(2) })).visit.hostName).toBe('Maryam Noor');
  });
});
