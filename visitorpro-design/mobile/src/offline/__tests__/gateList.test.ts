import type { GateList, GatePass } from '@/api/schema';
import { signIn, signOut } from '@/features/auth/session';
import { sha256Hex } from '@/lib/sha256';
import { db, MOCK_PASSWORD } from '@/mocks/db';

import { freshDevice } from '../../../test/app';
import { setOnline } from '../../../test/network';
import { EARLY_ARRIVAL_MS, readGateList, refreshGateList, resetGateMemory, validateLocally } from '../gateList';

const NOW = Date.parse('2026-12-07T10:00:00.000Z');
const hours = (h: number) => new Date(NOW + h * 3_600_000).toISOString();
const gatePass = (over: Partial<GatePass> = {}): GatePass => ({
  id: 'p_1',
  visitId: 'v_1',
  number: 'VP-0472',
  tokenHash: sha256Hex('qr.v_1.signed'),
  siteId: 'site_main',
  validFrom: hours(-1),
  validTo: hours(8),
  status: 'active',
  visitStatus: 'expected',
  visitorName: 'Sana Malik',
  company: 'Orbit Interiors',
  hostName: 'Hamza Ali',
  blocked: false,
  ...over,
});
const list = (...passes: GatePass[]): GateList => ({ generatedAt: hours(-0.5), passes });
const check = (p: GatePass, site: string | null = 'site_main', queued = {}) => validateLocally(list(p), { token: 'qr.v_1.signed' }, site, NOW, queued);

describe('offline scan rules (same order as the server)', () => {
  it('matches a scanned token by its hash, or a typed pass number', () => {
    expect(check(gatePass())).toMatchObject({ result: 'valid', action: 'check_in', pass: { visitorName: 'Sana Malik' } });
    expect(validateLocally(list(gatePass()), { number: ' vp-0472 ' }, 'site_main', NOW)).toMatchObject({ result: 'valid' });
    expect(validateLocally(list(gatePass()), { token: 'forged' }, 'site_main', NOW).result).toBe('not_found');
  });

  it('returns each result state', () => {
    expect(check(gatePass({ validTo: hours(-0.1) })).result).toBe('expired');
    expect(check(gatePass({ validFrom: hours(3) })).result).toBe('not_yet_valid');
    expect(check(gatePass({ validFrom: new Date(NOW + EARLY_ARRIVAL_MS - 60_000).toISOString() })).result).toBe('valid');
    expect(check(gatePass(), 'site_gate2').result).toBe('wrong_site');
    expect(check(gatePass(), null).result).toBe('valid');
    expect(check(gatePass({ status: 'revoked' }))).toMatchObject({ result: 'blocked', blockedBy: 'revoked' });
    expect(check(gatePass({ blocked: true }))).toMatchObject({ result: 'blocked', blockedBy: 'watchlist' });
    expect(check(gatePass({ visitStatus: 'on_site', status: 'used' }))).toMatchObject({ result: 'valid', action: 'check_out' });
    expect(check(gatePass({ visitStatus: 'overstay', status: 'expired', validTo: hours(-2) }))).toMatchObject({ result: 'valid', action: 'check_out' });
    expect(check(gatePass({ visitStatus: 'left' })).result).toBe('used');
  });

  it('sees what this phone already queued for the visit', () => {
    expect(check(gatePass(), 'site_main', { v_1: 'checkIn' })).toMatchObject({ result: 'valid', action: 'check_out' });
    expect(check(gatePass(), 'site_main', { v_1: 'checkOut' }).result).toBe('used');
  });
});

describe('saved gate list', () => {
  beforeEach(async () => {
    await freshDevice();
    await signIn('imran.shah', MOCK_PASSWORD);
  });

  it('downloads, survives a restart, and keeps the saved list when offline', async () => {
    const fresh = await refreshGateList();
    expect(fresh.passes.length).toBeGreaterThan(0);
    resetGateMemory();
    expect(await readGateList()).toEqual(fresh);

    setOnline(false);
    await expect(refreshGateList()).rejects.toMatchObject({ code: 'network' });
    expect(await readGateList()).toEqual(fresh);
    // Nothing on the phone holds a QR token.
    expect(JSON.stringify(await readGateList())).not.toContain(db.current.passes[0]!.qrToken);
  });

  it('is wiped on sign-out', async () => {
    await refreshGateList();
    await signOut();
    resetGateMemory();
    await signIn('imran.shah', MOCK_PASSWORD);
    expect(await readGateList()).toBeNull();
  });
});
