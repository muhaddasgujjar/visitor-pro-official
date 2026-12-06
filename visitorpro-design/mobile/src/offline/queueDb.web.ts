import type { NewQueueItem, QueueDb, QueueItem } from './types';

/**
 * Web is a preview target: expo-sqlite on web needs WebAssembly and cross-origin isolation headers
 * the dev server does not send. The queue works the same but lives in memory, so a reload empties it.
 */
export async function openQueueDb(): Promise<QueueDb> {
  let rows: QueueItem[] = [];
  let seq = 0;
  return {
    all: async () => rows.map((r) => ({ ...r })),
    insert: async (item: NewQueueItem) => {
      const row: QueueItem = { ...item, seq: ++seq, createdAt: new Date().toISOString(), attempts: 0, status: 'pending', errorCode: null, errorMessage: null };
      rows.push(row);
      return { ...row };
    },
    update: async (id, patch) => {
      rows = rows.map((r) => (r.id === id ? { ...r, ...patch } : r));
    },
    remove: async (id) => {
      rows = rows.filter((r) => r.id !== id);
    },
  };
}
