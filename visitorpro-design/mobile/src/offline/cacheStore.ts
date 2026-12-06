import { openEncryptedDatabase } from '@/lib/encryptedDb';

/** What the phone keeps for offline use: the gate list (scans) and the last roll call (emergency). */
export type CacheKind = 'gateList' | 'rollCall';

/** One row per member, organization and kind. Wiped on sign-out (it holds visitor names). */
export type CacheStore = {
  read: <T>(userId: string, orgId: string, kind: CacheKind) => Promise<T | null>;
  write: (userId: string, orgId: string, kind: CacheKind, value: unknown) => Promise<void>;
  clear: () => Promise<void>;
};

export async function openCacheStore(): Promise<CacheStore> {
  // Encrypted at rest like the queue (it holds visitor names).
  const db = await openEncryptedDatabase('visitorpro-cache.db');
  await db.execAsync(
    'CREATE TABLE IF NOT EXISTS cache (user_id TEXT NOT NULL, org_id TEXT NOT NULL, kind TEXT NOT NULL, saved_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (user_id, org_id, kind));',
  );
  return {
    read: async <T,>(userId: string, orgId: string, kind: CacheKind) => {
      const rows = await db.getAllAsync<{ payload: string }>('SELECT payload FROM cache WHERE user_id = ? AND org_id = ? AND kind = ?', [userId, orgId, kind]);
      return rows[0] ? (JSON.parse(rows[0].payload) as T) : null;
    },
    write: async (userId, orgId, kind, value) => {
      await db.runAsync('INSERT OR REPLACE INTO cache (user_id, org_id, kind, saved_at, payload) VALUES (?, ?, ?, ?, ?)', [userId, orgId, kind, new Date().toISOString(), JSON.stringify(value)]);
    },
    clear: async () => {
      await db.runAsync('DELETE FROM cache');
    },
  };
}

let storePromise: Promise<CacheStore> | null = null;
/** The one store of the app (opened on first use). */
export const getCacheStore = () => (storePromise ??= openCacheStore());
/** Tests: a restart reopens the store (the data stays). */
export function resetCacheStore(): void {
  storePromise = null;
}
