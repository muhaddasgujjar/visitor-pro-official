import { ApiError } from '@/api';
import { signIn } from '@/features/auth/session';
import { dropPhoto, readPhoto } from '@/lib/photo';
import { db, MOCK_PASSWORD } from '@/mocks/db';

import { freshDevice } from '../../../test/app';
import { signInAs } from '../../../test/mockClient';
import { setOnline } from '../../../test/network';
import { discardItem, enqueue, flushQueue, retryItem, useQueueStore } from '../queue';
import type { RegisterPayload } from '../types';

/** Milestone 8: offline queue edge cases and conflict handling on sync. */
const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
const items = () => useQueueStore.getState().items;
const visit = (id: string) => db.current.visits.find((v) => v.id === id)!;
let keyNo = 0;
const key = () => `edge-key-${++keyNo}`;
const visitItem = (kind: 'checkIn' | 'checkOut', visitId: string, localAt = minutesAgo(5)) =>
  enqueue({ kind, orgId: 'org_crescent', visitId, label: visit(visitId).visitor.name, payload: { visitId }, idempotencyKey: key(), localAt });

beforeEach(async () => {
  await freshDevice();
  await signIn('imran.shah', MOCK_PASSWORD);
  (dropPhoto as jest.Mock).mockClear();
});
afterEach(() => jest.restoreAllMocks());

describe('conflicts on sync', () => {
  it('a check-in another phone already made is dropped as done, not failed', async () => {
    setOnline(false);
    await visitItem('checkIn', 'v_sana');
    setOnline(true);
    // Before this phone syncs, Hamza checks Sana in at the desk.
    await (await signInAs('hamza.ali')).visits.checkIn('v_sana', {});
    await flushQueue();
    expect(items()).toEqual([]);
    expect(useQueueStore.getState().notice?.text).toBe('Sana Malik was already checked in on another phone. Nothing was lost.');
    expect(visit('v_sana').status).toBe('on_site');
  });

  it('a check-out another phone already made is dropped as done; the first time is kept', async () => {
    setOnline(false);
    await visitItem('checkOut', 'v_rina', minutesAgo(20));
    setOnline(true);
    await (await signInAs('hamza.ali')).visits.checkOut('v_rina', {});
    const firstOut = visit('v_rina').outAt;
    await flushQueue();
    expect(items()).toEqual([]);
    expect(useQueueStore.getState().notice?.text).toBe('Rina Sari was already checked out on another phone. Nothing was lost.');
    expect(visit('v_rina').outAt).toBe(firstOut);
  });

  it('a check-out queued after a rejected check-in waits with that reason, and goes after a retry', async () => {
    db.current.passes.find((p) => p.visitId === 'v_sana')!.status = 'revoked';
    setOnline(false);
    await visitItem('checkIn', 'v_sana', minutesAgo(30));
    await visitItem('checkOut', 'v_sana', minutesAgo(10));
    setOnline(true);
    await flushQueue();
    expect(items().map((i) => [i.kind, i.status, i.errorCode, i.errorMessage])).toEqual([
      ['checkIn', 'failed', 'pass_revoked', 'This gate pass was revoked.'],
      ['checkOut', 'failed', 'blocked_by_earlier', 'Waits for the check-in before it, which was not accepted.'],
    ]);

    db.current.passes.find((p) => p.visitId === 'v_sana')!.status = 'active';
    await retryItem(items()[0]!.id);
    expect(items()).toEqual([]);
    expect(visit('v_sana')).toMatchObject({ status: 'left' });
  });

  it('discarding the rejected check-in sends the held check-out on its own merits', async () => {
    db.current.passes.find((p) => p.visitId === 'v_sana')!.status = 'revoked';
    setOnline(false);
    await visitItem('checkIn', 'v_sana');
    await visitItem('checkOut', 'v_sana');
    setOnline(true);
    await flushQueue();
    await discardItem(items()[0]!.id);
    expect(items().map((i) => [i.kind, i.status])).toEqual([['checkOut', 'pending']]);
    await flushQueue();
    // Sana never came in, so the server refuses the check-out with its own reason.
    expect(items().map((i) => [i.kind, i.status, i.errorCode])).toEqual([['checkOut', 'failed', 'conflict']]);
  });
});

describe('queue edge cases', () => {
  it('a second tap on the same check-out while the first waits adds nothing', async () => {
    setOnline(false);
    const first = await visitItem('checkOut', 'v_rina');
    const second = await visitItem('checkOut', 'v_rina');
    expect(second.id).toBe(first.id);
    expect(items()).toHaveLength(1);
  });

  it('a photo file gone from the phone fails the item instead of blocking the queue for ever', async () => {
    const payload: RegisterPayload = {
      input: { visitor: { name: 'Noman Q.', phone: '+92 333 1112223', idType: 'cnic', idNumber: '35202-1112223-4' }, hostId: 'u_hamza', purpose: 'Meeting', consent: true },
      idPhoto: { uri: 'file:///documents/pending-photos/gone.jpg', key: null },
      photo: null,
    };
    setOnline(false);
    await enqueue({ kind: 'register', orgId: 'org_crescent', visitId: null, label: 'Noman Q.', payload, idempotencyKey: key(), localAt: minutesAgo(3) });
    await visitItem('checkOut', 'v_rina');
    (readPhoto as jest.Mock).mockRejectedValueOnce(new Error('ENOENT'));
    const { api } = await import('@/api');
    const signUpload = jest.spyOn(api.files, 'signUpload');
    setOnline(true);
    await flushQueue();
    expect(items().map((i) => [i.kind, i.status, i.errorCode, i.errorMessage])).toEqual([
      ['register', 'failed', 'photo_missing', 'A photo saved for this item is no longer on the phone. Discard it and do it again.'],
    ]);
    // No upload slot was asked for the missing file, and the check-out after it went through.
    expect(signUpload).not.toHaveBeenCalled();
    expect(visit('v_rina').status).toBe('left');
  });

  it('a server error or the rate limit keeps the item waiting, in order', async () => {
    setOnline(false);
    await visitItem('checkOut', 'v_rina');
    await visitItem('checkIn', 'v_sana');
    setOnline(true);
    const { api } = await import('@/api');
    jest.spyOn(api.visits, 'checkOut').mockRejectedValueOnce(new ApiError('rate_limited', 'Slow down', 429));
    await flushQueue();
    expect(items().map((i) => [i.kind, i.status, i.attempts])).toEqual([
      ['checkOut', 'pending', 1],
      ['checkIn', 'pending', 0],
    ]);
    await flushQueue();
    expect(items()).toEqual([]);
  });
});
