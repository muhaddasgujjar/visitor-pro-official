import { signIn } from '@/features/auth/session';
import { MOCK_PASSWORD } from '@/mocks/db';
import { enqueue, loadQueue, resetQueueMemory, useQueueStore } from '@/offline/queue';

import { freshDevice } from '../../../test/app';
import { secureStoreData, setItemAsync } from '../../../test/secureStoreMock';
import { sqliteKeys } from '../../../test/sqliteMock';
import { keyPragma, localDatabaseKey, resetDatabaseKeyMemory } from '../dbKey';

/** Milestone 8: the queue and the gate list are encrypted on the phone with a key from secure storage. */
describe('local database encryption', () => {
  beforeEach(async () => {
    await freshDevice();
    await signIn('imran.shah', MOCK_PASSWORD);
  });

  it('makes one random 256-bit key, kept only in secure storage on this device', async () => {
    const key = await localDatabaseKey();
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(await localDatabaseKey()).toBe(key);
    expect(secureStoreData.get('vp.localDbKey')).toBe(key);
    expect(setItemAsync).toHaveBeenCalledWith('vp.localDbKey', key, { keychainAccessible: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY' });
    expect(keyPragma(key)).toBe(`PRAGMA key = "x'${key}'";`);
    expect(() => keyPragma("x'; DROP TABLE queue; --")).toThrow('Bad database key');
  });

  it('opens the queue with that key, and the same key after a restart', async () => {
    await enqueue({ kind: 'checkOut', orgId: 'org_crescent', visitId: 'v_rina', label: 'Rina Sari', payload: { visitId: 'v_rina' }, idempotencyKey: 'k1', localAt: new Date().toISOString() });
    const key = secureStoreData.get('vp.localDbKey');
    expect(sqliteKeys.get('visitorpro-queue.db')).toBe(key);
    resetQueueMemory();
    resetDatabaseKeyMemory();
    await loadQueue();
    expect(useQueueStore.getState().items).toHaveLength(1);
  });

  it('a file whose key was lost is unreadable: it is replaced, and offline work goes on', async () => {
    await enqueue({ kind: 'checkOut', orgId: 'org_crescent', visitId: 'v_rina', label: 'Rina Sari', payload: { visitId: 'v_rina' }, idempotencyKey: 'k1', localAt: new Date().toISOString() });
    // Secure storage lost (a phone restored from a backup without its Keychain): a new key is made.
    secureStoreData.delete('vp.localDbKey');
    resetQueueMemory();
    resetDatabaseKeyMemory();
    await loadQueue();
    expect(useQueueStore.getState().items).toEqual([]);
    expect(sqliteKeys.get('visitorpro-queue.db')).toBe(secureStoreData.get('vp.localDbKey'));
    await enqueue({ kind: 'checkOut', orgId: 'org_crescent', visitId: 'v_rina', label: 'Rina Sari', payload: { visitId: 'v_rina' }, idempotencyKey: 'k2', localAt: new Date().toISOString() });
    expect(useQueueStore.getState().items).toHaveLength(1);
  });
});
