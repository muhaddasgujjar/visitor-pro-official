import type { RegistrationCheck, Visit } from '@/api/schema';
import { en } from '@/i18n/en';

import { CONSENT_POLICY_VERSION } from '../consent';

import {
  blockedWithoutCamera,
  checkOutcome,
  idStepReady,
  overrideNoteValid,
  photoStepReady,
  registrationSchema,
  registrationSteps,
  type RegisterPolicy,
} from '../register/rules';

const base = { name: 'Zara Ahmed', phone: '+92 333 4445556', company: '', hostId: 'u_hamza', purpose: 'Meeting', idType: 'cnic' as const, idNumber: '' };
const errorsFor = (requireIdScan: boolean, over: Partial<Omit<typeof base, 'idType'>> & { idType?: 'cnic' | 'passport' | 'licence' }) => {
  const r = registrationSchema({ requireIdScan }).safeParse({ ...base, ...over });
  return r.success ? {} : Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message]));
};

describe('registration form: CNIC and ID rules', () => {
  it.each(['35202-1234567-1', '61101-2345678-5'])('accepts the CNIC %s', (id) => {
    expect(errorsFor(true, { idNumber: id })).toEqual({});
  });

  it.each(['3520212345671', '35202-123456-1', '35202-1234567-12', 'ABCDE-1234567-1'])('rejects the CNIC %s with the format hint', (id) => {
    expect(errorsFor(false, { idNumber: id })).toEqual({ idNumber: 'Enter the CNIC as 12345-1234567-1' });
  });

  it('needs an ID number only when the ID policy is on', () => {
    expect(errorsFor(true, {})).toEqual({ idNumber: 'This organization needs the ID number.' });
    expect(errorsFor(false, {})).toEqual({});
  });

  it('does not apply the CNIC format to a passport', () => {
    expect(errorsFor(true, { idType: 'passport', idNumber: 'AB1234567' })).toEqual({});
  });

  it('checks name, phone, host and purpose', () => {
    expect(Object.keys(errorsFor(false, { name: 'Z', phone: '12345', hostId: '', purpose: '' })).sort()).toEqual(['hostId', 'name', 'phone', 'purpose']);
    expect(errorsFor(false, { phone: '0333-4445556' })).toEqual({});
  });
});

describe('registration steps and photo policy gating', () => {
  const policy = (over: Partial<RegisterPolicy>): RegisterPolicy => ({ requireIdScan: true, photoPolicy: 'optional', consent: true, ...over });

  it('has no photo step when the policy is off, and no consent step when consent is off', () => {
    expect(registrationSteps(policy({ photoPolicy: 'off' }))).toEqual(['details', 'visit', 'id', 'consent']);
    expect(registrationSteps(policy({ photoPolicy: 'required' }))).toEqual(['details', 'visit', 'id', 'photo', 'consent']);
    expect(registrationSteps(policy({ photoPolicy: 'optional', consent: false }))).toEqual(['details', 'visit', 'id', 'photo']);
  });

  it('lets an optional photo be skipped, never a required one', () => {
    expect(photoStepReady({ photoPolicy: 'optional' }, null)).toBe(true);
    expect(photoStepReady({ photoPolicy: 'required' }, null)).toBe(false);
    expect(photoStepReady({ photoPolicy: 'required' }, 'visitor_photo/1.jpg')).toBe(true);
  });

  it('needs the ID number and photo when the ID policy is on', () => {
    expect(idStepReady({ requireIdScan: true }, { idNumber: '35202-1234567-1', idPhoto: null })).toBe(false);
    expect(idStepReady({ requireIdScan: true }, { idNumber: '35202-1234567-1', idPhoto: 'id/1.jpg' })).toBe(true);
    expect(idStepReady({ requireIdScan: false }, { idNumber: '', idPhoto: null })).toBe(true);
  });

  it('blocks registration without a camera only where the policy needs the photo', () => {
    expect(blockedWithoutCamera(policy({ requireIdScan: true }), 'id')).toBe(true);
    expect(blockedWithoutCamera(policy({ requireIdScan: false }), 'id')).toBe(false);
    expect(blockedWithoutCamera(policy({ photoPolicy: 'required' }), 'photo')).toBe(true);
    expect(blockedWithoutCamera(policy({ photoPolicy: 'optional' }), 'photo')).toBe(false);
  });
});

describe('duplicate and watchlist handling', () => {
  const visit = { id: 'v_rina' } as Visit;
  const check = (over: Partial<RegistrationCheck>): RegistrationCheck => ({ duplicates: [], watchlist: null, ...over });

  it('goes on when nothing is found', () => {
    expect(checkOutcome(check({}), true)).toEqual({ kind: 'clear' });
  });

  it('warns on a duplicate', () => {
    expect(checkOutcome(check({ duplicates: [visit] }), false)).toEqual({ kind: 'duplicate', visits: [visit] });
  });

  it('blocks a watchlist match before any duplicate, with the override for guards and admins only', () => {
    expect(checkOutcome(check({ duplicates: [visit], watchlist: { reason: 'Failed ID check' } }), true)).toEqual({
      kind: 'watchlist',
      reason: 'Failed ID check',
      canOverride: true,
    });
    expect(checkOutcome(check({ watchlist: { reason: 'x' } }), false)).toMatchObject({ canOverride: false });
  });

  it('needs a real note to override', () => {
    expect(overrideNoteValid('  ok ')).toBe(false);
    expect(overrideNoteValid('Cleared by security head')).toBe(true);
  });
});

describe('consent policy version (Milestone 8)', () => {
  it('changes whenever the consent text changes', () => {
    // If this fails, the consent wording changed: bump CONSENT_POLICY_VERSION, then record the new text here.
    const recorded: Record<string, string> = {
      '2026-12-06.1':
        'I agree that {{org}} stores my name, phone, ID and photo for the visitor log, keeps ID images encrypted and deletes them after the retention period, and I accept the visit terms and the non-disclosure agreement.',
    };
    expect(en['register.consentText']).toBe(recorded[CONSENT_POLICY_VERSION]);
  });
});
