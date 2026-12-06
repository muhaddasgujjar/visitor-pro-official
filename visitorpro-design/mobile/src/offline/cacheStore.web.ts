import type { CacheKind, CacheStore } from './cacheStore';

export type { CacheKind, CacheStore } from './cacheStore';

/** Web preview: in memory, for the same reason as the queue (see queueDb.web.ts). */
export async function openCacheStore(): Promise<CacheStore> {
  const rows = new Map<string, unknown>();
  const key = (userId: string, orgId: string, kind: CacheKind) => `${userId}:${orgId}:${kind}`;
  return {
    read: async <T,>(userId: string, orgId: string, kind: CacheKind) => (rows.get(key(userId, orgId, kind)) as T | undefined) ?? null,
    write: async (userId, orgId, kind, value) => void rows.set(key(userId, orgId, kind), value),
    clear: async () => rows.clear(),
  };
}

let storePromise: Promise<CacheStore> | null = null;
export const getCacheStore = () => (storePromise ??= openCacheStore());
export function resetCacheStore(): void {
  storePromise = null;
}
