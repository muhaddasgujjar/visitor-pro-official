import type { EquipmentItem } from '@/api/schema';
import { isValidCnic, isValidPlate, normalizePlate } from '@/lib/validation';

import {
  MAX_QTY,
  addItem,
  changeQty,
  entryPhotosReady,
  entryPhotosToSend,
  evaluateReturn,
  lineState,
  newPassSchema,
  photoNeed,
  plateInput,
  removeItem,
  returnPhotoReady,
  step,
  stillOut,
  type ReturnDraft,
} from '../rules';

const item = (id: string, qtyExpected: number, qtyReturned: number | null = null): EquipmentItem => ({ id, name: id, qtyExpected, qtyReturned });
const draft = (over: Partial<ReturnDraft> = {}): ReturnDraft => ({ counts: {}, checks: [true, true, true], photo: null, note: '', partial: false, ...over });

describe('plate normalization', () => {
  it.each([
    ['lea 5521', 'LEA-5521'],
    ['LEA5521', 'LEA-5521'],
    ['lea--5521', 'LEA-5521'],
    [' lhr-6620 ', 'LHR-6620'],
    ['ict 22 10', 'ICT-22-10'],
    ['', ''],
  ])('%s -> %s', (raw, out) => expect(normalizePlate(raw)).toBe(out));

  it('accepts 4 to 10 letters and digits with at least one digit', () => {
    expect(isValidPlate('LEA-5521')).toBe(true);
    expect(isValidPlate('ab1')).toBe(false);
    expect(isValidPlate('ABCDEF')).toBe(false);
    expect(isValidPlate('ABCDE-123456')).toBe(false);
  });

  it('keeps the typed plate upper case and drops other characters', () => {
    expect(plateInput('lea_55*21')).toBe('LEA5521');
    expect(plateInput('lea 5521')).toBe('LEA 5521');
  });
});

describe('driver CNIC', () => {
  it('needs the 12345-1234567-1 form', () => {
    const schema = newPassSchema();
    const base = { driverName: 'Waqas', phone: '0300 1234567', plate: 'LEA 5521', vehicleType: 'Truck', people: 2, helper: '', purpose: 'Event setup', direction: 'in' as const };
    expect(schema.safeParse({ ...base, driverCnic: '35201-1234567-3' }).success).toBe(true);
    for (const bad of ['3520112345673', '35201-123456-73', '35201-1234567-', 'abcde-1234567-1']) {
      expect(isValidCnic(bad)).toBe(false);
      const r = schema.safeParse({ ...base, driverCnic: bad });
      expect(r.success).toBe(false);
      expect(r.error?.issues[0]?.message).toBe('The driver CNIC has 13 digits: 12345-1234567-1.');
    }
  });
});

describe('item stepper rules', () => {
  it('keeps a stepper inside its limits', () => {
    expect(step(1, -1, 1, 12)).toBe(1);
    expect(step(12, 1, 1, 12)).toBe(12);
    expect(step(4, 1, 1, 12)).toBe(5);
  });

  it('adds items with a name and a quantity of 1 to 999, merging the same name', () => {
    let r = addItem([], '  ', 2, 'a');
    expect(r.error).toBe('name');
    r = addItem([], 'Chairs', 0, 'a');
    expect(r.error).toBe('qty');
    r = addItem([], 'Chairs', MAX_QTY + 1, 'a');
    expect(r.error).toBe('qty');
    r = addItem([], '  Chairs ', 4, 'a');
    expect(r).toEqual({ items: [{ key: 'a', name: 'Chairs', qty: 4 }], error: null });
    r = addItem(r.items, 'chairs', 3, 'b');
    expect(r.items).toEqual([{ key: 'a', name: 'Chairs', qty: 7 }]);
    r = addItem(r.items, 'Tables', 1, 'c');
    expect(r.items.map((i) => i.name)).toEqual(['Chairs', 'Tables']);
  });

  it('never steps an item below 1 or above 999; removing drops the row', () => {
    const items = [{ key: 'a', name: 'Chairs', qty: 1 }];
    expect(changeQty(items, 'a', -1)[0]!.qty).toBe(1);
    expect(changeQty([{ key: 'a', name: 'Chairs', qty: 999 }], 'a', 1)[0]!.qty).toBe(999);
    expect(changeQty(items, 'a', 1)[0]!.qty).toBe(2);
    expect(removeItem(items, 'a')).toEqual([]);
  });
});

describe('photo policy gating', () => {
  const none = { vehicle: null, load: null };
  const one = { vehicle: 'file:///v.jpg', load: null };
  const both = { vehicle: 'file:///v.jpg', load: 'file:///l.jpg' };

  it('entry: Off hides and sends nothing, Optional allows none, Required needs vehicle and load', () => {
    expect(photoNeed('off')).toBe('hidden');
    expect(entryPhotosReady('off', none)).toBe(true);
    expect(entryPhotosToSend('off', both)).toEqual([]);
    expect(photoNeed('optional')).toBe('optional');
    expect(entryPhotosReady('optional', none)).toBe(true);
    expect(entryPhotosToSend('optional', one)).toEqual(['file:///v.jpg']);
    expect(photoNeed('required')).toBe('required');
    expect(entryPhotosReady('required', none)).toBe(false);
    expect(entryPhotosReady('required', one)).toBe(false);
    expect(entryPhotosReady('required', both)).toBe(true);
  });

  it('return: Required needs the return photo, unless the return is partial', () => {
    expect(returnPhotoReady('off', null, false)).toBe(true);
    expect(returnPhotoReady('optional', null, false)).toBe(true);
    expect(returnPhotoReady('required', null, false)).toBe(false);
    expect(returnPhotoReady('required', 'file:///r.jpg', false)).toBe(true);
    expect(returnPhotoReady('required', null, true)).toBe(true);
    const pass = { items: [item('a', 2)] };
    expect(evaluateReturn(pass, draft({ counts: { a: 2 } }), 'required').problem).toBe('photo');
    expect(evaluateReturn(pass, draft({ counts: { a: 2 }, photo: 'file:///r.jpg' }), 'required').problem).toBeNull();
    expect(evaluateReturn(pass, draft({ counts: { a: 2 } }), 'off').problem).toBeNull();
  });
});

describe('return check', () => {
  const pass = { items: [item('chairs', 40), item('tables', 8)] };

  it('describes each line against what is still out', () => {
    expect(lineState(pass.items[0]!, null)).toEqual({ kind: 'uncounted' });
    expect(lineState(pass.items[0]!, 40)).toEqual({ kind: 'matches' });
    expect(lineState(pass.items[0]!, 38)).toEqual({ kind: 'short', by: 2 });
    expect(lineState(pass.items[0]!, 41)).toEqual({ kind: 'extra', by: 1 });
    expect(stillOut(item('x', 10, 4))).toBe(6);
    expect(lineState(item('x', 10, 4), 6)).toEqual({ kind: 'matches' });
  });

  it('needs every item counted and the three checks answered', () => {
    expect(evaluateReturn(pass, draft({ counts: { chairs: 40 } }), 'off')).toMatchObject({ counted: 1, total: 2, problem: 'count' });
    expect(evaluateReturn(pass, draft({ counts: { chairs: 40, tables: 8 }, checks: [true, null, true] }), 'off').problem).toBe('checks');
  });

  it('all matching is Verified with no note needed', () => {
    const r = evaluateReturn(pass, draft({ counts: { chairs: 40, tables: 8 } }), 'off');
    expect(r).toMatchObject({ outcome: 'verified', mismatch: false, problem: null });
  });

  it('a mismatch needs a note and closes as Issue', () => {
    const short = draft({ counts: { chairs: 38, tables: 8 } });
    expect(evaluateReturn(pass, short, 'off')).toMatchObject({ outcome: 'issue', mismatch: true, problem: 'note' });
    expect(evaluateReturn(pass, { ...short, note: '2 chairs left at the hall' }, 'off')).toMatchObject({ outcome: 'issue', problem: null });
    // A failed vehicle check is a mismatch even when the counts match.
    const failed = draft({ counts: { chairs: 40, tables: 8 }, checks: [true, false, true] });
    expect(evaluateReturn(pass, failed, 'off')).toMatchObject({ outcome: 'issue', problem: 'note' });
  });

  it('a partial return keeps the pass open: something left, nothing extra, checks passed', () => {
    const part = draft({ partial: true, counts: { chairs: 30, tables: 8 } });
    expect(evaluateReturn(pass, part, 'required')).toMatchObject({ outcome: 'partial', mismatch: false, problem: null });
    expect(evaluateReturn(pass, { ...part, counts: { chairs: 40, tables: 8 } }, 'off').problem).toBe('partialNothingLeft');
    expect(evaluateReturn(pass, { ...part, counts: { chairs: 41, tables: 0 } }, 'off').problem).toBe('partialExtra');
    expect(evaluateReturn(pass, { ...part, checks: [true, false, true] }, 'off').problem).toBe('partialChecks');
  });

  it('after a partial return, only what is still out is counted', () => {
    const later = { items: [item('chairs', 40, 30), item('tables', 8, 8)] };
    const r = evaluateReturn(later, draft({ counts: { chairs: 10 } }), 'off');
    expect(r).toMatchObject({ counted: 1, total: 1, outcome: 'verified', problem: null });
  });
});
