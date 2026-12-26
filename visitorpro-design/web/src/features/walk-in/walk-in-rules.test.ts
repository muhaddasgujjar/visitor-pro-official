import type { Visit } from '@/api/schema';
import { CONSENT_POLICY_VERSION } from '@/features/visitors/consent';

import { firstUnderLimit, PhotoError } from './photo';
import { blankWalkIn, formatIdInput, overrideNoteValid, stopFor, walkInInput, walkInProblems, type WalkInDraft, type WalkInPolicy } from './walk-in-rules';

const strict: WalkInPolicy = { requireIdScan: true, photoPolicy: 'required', consent: true };
const relaxed: WalkInPolicy = { requireIdScan: false, photoPolicy: 'optional', consent: false };
const jpeg = new Blob(['x'], { type: 'image/jpeg' });
const full: WalkInDraft = {
  ...blankWalkIn('u_sara'),
  name: ' Zara Iqbal ',
  phone: '0300 5556677',
  purpose: 'Meeting',
  idNumber: '35202-1234567-1',
  idPhoto: jpeg,
  photo: jpeg,
  consent: true,
};
const fields = (d: WalkInDraft, p: WalkInPolicy) => walkInProblems(d, p).map((x) => x.field);

describe('walkInProblems', () => {
  it('asks for everything a strict organization needs, in the order of the form', () => {
    expect(fields(blankWalkIn(''), strict)).toEqual(['name', 'phone', 'hostId', 'purpose', 'idNumber', 'idPhoto', 'photo', 'consent']);
    expect(fields(full, strict)).toEqual([]);
  });
  it('asks for no ID, photo or consent where the organization does not', () => {
    expect(fields({ ...full, idNumber: '', idPhoto: null, photo: null, consent: false }, relaxed)).toEqual([]);
  });
  it('checks an ID number that was entered, even an optional one', () => {
    expect(walkInProblems({ ...full, idNumber: '35202-12' }, relaxed)[0]?.message).toBe('walkIn.err.cnic');
    expect(walkInProblems({ ...full, idType: 'passport', idNumber: 'AB1' }, relaxed)[0]?.message).toBe('walkIn.err.idShort');
    expect(fields({ ...full, idType: 'passport', idNumber: 'AB1234567' }, relaxed)).toEqual([]);
  });
});

it('formats an ID number as it is typed', () => {
  expect(formatIdInput('cnic', '3520212345671')).toBe('35202-1234567-1');
  expect(formatIdInput('passport', 'ab123')).toBe('AB123');
});

describe('walkInInput', () => {
  it('sends the consent with the version that was accepted', () => {
    expect(walkInInput(full, strict)).toMatchObject({ visitor: { name: 'Zara Iqbal', idType: 'cnic' }, consent: true, consentVersion: CONSENT_POLICY_VERSION, watchlistOverrideNote: undefined });
  });
  it('sends no ID type without a number, and no version when consent is off', () => {
    const input = walkInInput({ ...full, idNumber: '' }, relaxed, ' Police escort ');
    expect(input.visitor.idType).toBeUndefined();
    expect(input).toMatchObject({ consent: true, consentVersion: undefined, watchlistOverrideNote: 'Police escort' });
  });
});

it('stops at a watchlist match before a duplicate', () => {
  const visits = [{ id: 'v' } as Visit];
  expect(stopFor({ duplicates: [], watchlist: null })).toBeNull();
  expect(stopFor({ duplicates: visits, watchlist: null })).toEqual({ kind: 'duplicate', visits });
  expect(stopFor({ duplicates: visits, watchlist: { reason: 'Banned' } })).toEqual({ kind: 'watchlist', reason: 'Banned' });
  expect(overrideNoteValid('  ok  ')).toBe(false);
  expect(overrideNoteValid('With police')).toBe(true);
});

it('shrinks a photo until it fits, and gives up when it cannot', async () => {
  const sized = (n: number) => new Blob([new Uint8Array(n)]);
  const tries: string[] = [];
  const out = await firstUnderLimit(async (side, q) => {
    tries.push(`${side}@${q}`);
    return sized(tries.length === 4 ? 50 : 500);
  }, 100);
  expect(out.size).toBe(50);
  expect(tries).toEqual(['1280@0.8', '1280@0.65', '1280@0.5', '1024@0.8']);
  await expect(firstUnderLimit(async () => sized(500), 100)).rejects.toThrow(PhotoError);
});
