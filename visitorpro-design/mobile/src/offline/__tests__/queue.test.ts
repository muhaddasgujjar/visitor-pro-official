import { api, ApiError } from '@/api';
import { signIn } from '@/features/auth/session';
import { dropPhoto } from '@/lib/photo';
import { db, MOCK_PASSWORD } from '@/mocks/db';

import { freshDevice } from '../../../test/app';
import { setOnline } from '../../../test/network';
import { discardItem, enqueue, flushQueue, loadQueue, resetQueueMemory, retryItem, useQueueStore } from '../queue';
import type { RegisterPayload } from '../types';

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
const items = () => useQueueStore.getState().items;
const visit = (id: string) => db.current.visits.find((v) => v.id === id)!;
let keyNo = 0;
const key = () => `test-key-${++keyNo}`;

const visitItem = (kind: 'checkIn' | 'checkOut', visitId: string, localAt = minutesAgo(5)) =>
  enqueue({ kind, orgId: 'org_crescent', visitId, label: visit(visitId).visitor.name, payload: { visitId }, idempotencyKey: key(), localAt });

const walkIn = (name: string, photos: { id?: boolean; face?: boolean } = { id: true }): RegisterPayload => ({
  input: {
    visitor: { name, phone: '+92 333 4445556', idType: 'cnic', idNumber: '35202-3344556-7' },
    hostId: 'u_hamza',
    purpose: 'Meeting',
    consent: true,
  },
  idPhoto: photos.id ? { uri: `file:///documents/pending-photos/${name}-id.jpg`, key: null } : null,
  photo: photos.face ? { uri: `file:///documents/pending-photos/${name}-face.jpg`, key: null } : null,
});
const registerItem = (payload: RegisterPayload, localAt = minutesAgo(5)) =>
  enqueue({ kind: 'register', orgId: 'org_crescent', visitId: null, label: payload.input.visitor.name, payload, idempotencyKey: key(), localAt });

/** Makes the next call reach the server and then lose its response, like a connection that drops. */
function loseResponseOnce<T extends object, K extends keyof T>(target: T, method: K) {
  const original = target[method] as unknown as (...args: unknown[]) => Promise<unknown>;
  const spy = jest.spyOn(target, method as never) as jest.SpyInstance;
  spy.mockImplementationOnce(async (...args: unknown[]) => {
    await original(...args);
    throw new ApiError('network', 'Network request failed', 0);
  });
  return spy;
}

beforeEach(async () => {
  await freshDevice();
  await signIn('imran.shah', MOCK_PASSWORD);
  (dropPhoto as jest.Mock).mockClear();
});
afterEach(() => jest.restoreAllMocks());

describe('offline queue', () => {
  it('survives an app restart, in order, with its keys and local times', async () => {
    setOnline(false);
    const a = await visitItem('checkOut', 'v_rina', minutesAgo(9));
    const b = await visitItem('checkIn', 'v_sana', minutesAgo(4));
    await flushQueue(); // no connection: nothing leaves the phone
    expect(items().map((i) => i.attempts)).toEqual([1, 0]);

    // Restart: memory is gone, SQLite is not.
    resetQueueMemory();
    expect(items()).toEqual([]);
    await loadQueue();
    expect(items().map((i) => [i.kind, i.visitId, i.idempotencyKey, i.localAt, i.status])).toEqual([
      ['checkOut', 'v_rina', a.idempotencyKey, a.localAt, 'pending'],
      ['checkIn', 'v_sana', b.idempotencyKey, b.localAt, 'pending'],
    ]);

    setOnline(true);
    await flushQueue();
    expect(items()).toEqual([]);
    expect(visit('v_rina').status).toBe('left');
    expect(visit('v_sana').status).toBe('on_site');
  });

  it('sends in order; the server keeps the local time and records the sync time', async () => {
    setOnline(false);
    const inAt = minutesAgo(30);
    const outAt = minutesAgo(10);
    // Check-out only works after the check-in: a reversed order would be rejected.
    await visitItem('checkIn', 'v_sana', inAt);
    await visitItem('checkOut', 'v_sana', outAt);
    setOnline(true);
    await flushQueue();

    expect(items()).toEqual([]);
    expect(visit('v_sana')).toMatchObject({ status: 'left', inAt, outAt });
    const timeline = (await api.visits.get('v_sana')).timeline;
    const checkedIn = timeline.find((e) => e.type === 'checked_in')!;
    expect(checkedIn.at).toBe(inAt);
    expect(Date.parse(checkedIn.syncedAt!)).toBeGreaterThan(Date.parse(inAt));
    expect(timeline.find((e) => e.type === 'checked_out')?.syncedAt).not.toBeNull();
  });

  it('stops at a lost connection and keeps the rest in order', async () => {
    setOnline(false);
    await visitItem('checkIn', 'v_sana');
    await visitItem('checkOut', 'v_rina');
    await visitItem('checkOut', 'v_bilal');
    setOnline(true);
    jest.spyOn(api.visits, 'checkOut').mockRejectedValueOnce(new ApiError('network', 'Network request failed', 0));
    await flushQueue();
    expect(visit('v_sana').status).toBe('on_site');
    expect(items().map((i) => [i.visitId, i.status, i.attempts])).toEqual([
      ['v_rina', 'pending', 1],
      ['v_bilal', 'pending', 0],
    ]);
    await flushQueue();
    expect(items()).toEqual([]);
    expect(visit('v_bilal').status).toBe('left');
  });

  it('retries with the same key, so a write the server already applied is not applied twice', async () => {
    setOnline(false);
    await visitItem('checkIn', 'v_sana');
    await registerItem(walkIn('Zara Ahmed'));
    setOnline(true);

    loseResponseOnce(api.visits, 'checkIn');
    await flushQueue();
    expect(visit('v_sana').status).toBe('on_site'); // applied, but the phone never heard back
    expect(items()).toHaveLength(2);
    await flushQueue(); // same key: the server replays its answer instead of "not expected"
    expect(items()).toEqual([]);

    setOnline(false);
    await registerItem(walkIn('Omar Khan'));
    setOnline(true);
    loseResponseOnce(api.visits, 'create');
    await flushQueue();
    await flushQueue();
    expect(items()).toEqual([]);
    expect(db.current.visits.filter((v) => v.visitor.name === 'Omar Khan')).toHaveLength(1);
    expect(db.current.visits.filter((v) => v.visitor.name === 'Zara Ahmed')).toHaveLength(1);
    expect(db.current.audit.filter((a) => a.action === 'visit.checkin' && a.targetId === 'v_sana')).toHaveLength(1);
  });

  it('marks a rejected item failed with the reason, tells the user, and keeps sending the rest', async () => {
    db.current.passes.find((p) => p.visitId === 'v_sana')!.status = 'revoked';
    setOnline(false);
    await visitItem('checkIn', 'v_sana');
    await visitItem('checkOut', 'v_rina');
    await registerItem(walkIn('Kashif M.')); // on the watchlist: blocked at sync
    setOnline(true);
    await flushQueue();

    expect(items().map((i) => [i.kind, i.status, i.errorCode, i.errorMessage])).toEqual([
      ['checkIn', 'failed', 'pass_revoked', 'This gate pass was revoked.'],
      ['register', 'failed', 'watchlist_match', 'This visitor matches the watchlist.'],
    ]);
    expect(visit('v_rina').status).toBe('left');
    expect(useQueueStore.getState().notice?.text).toBe('Registration of Kashif M. was not accepted: This visitor matches the watchlist.');

    // The admin restores the pass: Retry sends it again with a new key (the old one was answered with a rejection).
    db.current.passes.find((p) => p.visitId === 'v_sana')!.status = 'active';
    await retryItem(items()[0]!.id);
    expect(visit('v_sana').status).toBe('on_site');
    expect(items().map((i) => i.kind)).toEqual(['register']);

    // Discard drops the item and the photos it kept on the phone.
    await discardItem(items()[0]!.id);
    expect(items()).toEqual([]);
    expect(dropPhoto).toHaveBeenCalledWith('file:///documents/pending-photos/Kashif M.-id.jpg');
    resetQueueMemory();
    await loadQueue();
    expect(items()).toEqual([]);
  });

  it('uploads each registration photo (both side by side) before its visit, item by item, and frees the files after', async () => {
    const order: string[] = [];
    // Record every step while the real calls still reach the mock server.
    const real = { sign: api.files.signUpload, put: api.files.put, create: api.visits.create };
    jest.spyOn(api.files, 'signUpload').mockImplementation((input, opts) => {
      order.push(`sign ${input.purpose}`);
      return real.sign(input, opts);
    });
    jest.spyOn(api.files, 'put').mockImplementation((url, body, type) => {
      order.push(`put ${new URL(url).pathname.split('/')[1]}`);
      return real.put(url, body, type);
    });
    jest.spyOn(api.visits, 'create').mockImplementation((input, opts) => {
      order.push(`create ${input.visitor.name}`);
      return real.create(input, opts);
    });

    setOnline(false);
    await registerItem(walkIn('Ayesha Siddiqui', { id: true, face: true }));
    await registerItem(walkIn('Bilal Raza', { id: true }));
    setOnline(true);
    await flushQueue();

    // Ayesha's two photos go up together (the second asks for its slot before the first is sent),
    // and only then is her visit created; Bilal's item follows.
    expect(order.slice(0, 4).sort()).toEqual(['put id', 'put visitor_photo', 'sign id_image', 'sign visitor_photo']);
    expect(order.indexOf('sign visitor_photo')).toBeLessThan(order.indexOf('put id'));
    expect(order.slice(4)).toEqual(['create Ayesha Siddiqui', 'sign id_image', 'put id', 'create Bilal Raza']);
    const ayesha = db.current.visits.find((v) => v.visitor.name === 'Ayesha Siddiqui')!;
    expect(ayesha.idImageKey).toMatch(/^id\//);
    expect(ayesha.photoKey).toMatch(/^visitor_photo\//);
    expect(dropPhoto).toHaveBeenCalledWith('file:///documents/pending-photos/Ayesha Siddiqui-face.jpg');
    expect(items()).toEqual([]);
  });

  it('remembers an uploaded photo, so a retry only sends what is missing', async () => {
    setOnline(false);
    await registerItem(walkIn('Hina Baig', { id: true, face: true }));
    setOnline(true);
    const put = jest.spyOn(api.files, 'put');
    put.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new ApiError('network', 'Network request failed', 0));
    await flushQueue();
    const saved = items()[0]!.payload as RegisterPayload;
    expect(saved.idPhoto?.key).toMatch(/^id\//);
    expect(saved.photo?.key).toBeNull();

    put.mockClear();
    await flushQueue();
    expect(put).toHaveBeenCalledTimes(1);
    expect(db.current.visits.find((v) => v.visitor.name === 'Hina Baig')?.idImageKey).toBe(saved.idPhoto?.key);
  });

  it('only sends the signed-in user’s items', async () => {
    setOnline(false);
    await enqueue({ kind: 'checkOut', orgId: 'org_crescent', visitId: 'v_rina', label: 'Rina Sari', payload: { visitId: 'v_rina' }, idempotencyKey: key(), localAt: minutesAgo(1), userId: 'u_hamza' });
    setOnline(true);
    await flushQueue();
    expect(visit('v_rina').status).toBe('on_site');
    expect(items()).toHaveLength(1);
  });
});
