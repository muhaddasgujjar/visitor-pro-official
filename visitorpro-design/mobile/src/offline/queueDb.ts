import type { SQLiteDatabase } from 'expo-sqlite';

import { openEncryptedDatabase } from '@/lib/encryptedDb';

import type { NewQueueItem, QueueDb, QueueItem } from './types';

const DB_NAME = 'visitorpro-queue.db';

type Row = {
  seq: number;
  id: string;
  user_id: string;
  org_id: string;
  kind: QueueItem['kind'];
  visit_id: string | null;
  label: string;
  payload: string;
  idempotency_key: string;
  local_at: string;
  created_at: string;
  attempts: number;
  status: QueueItem['status'];
  error_code: string | null;
  error_message: string | null;
};

const toItem = (r: Row): QueueItem => ({
  seq: r.seq,
  id: r.id,
  userId: r.user_id,
  orgId: r.org_id,
  kind: r.kind,
  visitId: r.visit_id,
  label: r.label,
  payload: JSON.parse(r.payload) as QueueItem['payload'],
  idempotencyKey: r.idempotency_key,
  localAt: r.local_at,
  createdAt: r.created_at,
  attempts: r.attempts,
  status: r.status,
  errorCode: r.error_code,
  errorMessage: r.error_message,
});

const columns: Record<string, string> = {
  payload: 'payload',
  attempts: 'attempts',
  status: 'status',
  errorCode: 'error_code',
  errorMessage: 'error_message',
  idempotencyKey: 'idempotency_key',
};

/**
 * The offline queue in SQLite, so it survives the app being closed (rule 4). One row per write,
 * synced in `seq` order. Payloads hold no tokens; the file is encrypted (ID numbers can wait in it).
 */
export async function openQueueDb(): Promise<QueueDb> {
  // Encrypted at rest (SQLCipher) with the device key.
  const db: SQLiteDatabase = await openEncryptedDatabase(DB_NAME);
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS queue (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      id TEXT NOT NULL UNIQUE,
      user_id TEXT NOT NULL,
      org_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      visit_id TEXT,
      label TEXT NOT NULL,
      payload TEXT NOT NULL,
      idempotency_key TEXT NOT NULL,
      local_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending',
      error_code TEXT,
      error_message TEXT
    );
  `);
  return {
    all: async () => (await db.getAllAsync<Row>('SELECT * FROM queue ORDER BY seq')).map(toItem),
    insert: async (item: NewQueueItem) => {
      const createdAt = new Date().toISOString();
      const res = await db.runAsync(
        'INSERT INTO queue (id, user_id, org_id, kind, visit_id, label, payload, idempotency_key, local_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [item.id, item.userId, item.orgId, item.kind, item.visitId, item.label, JSON.stringify(item.payload), item.idempotencyKey, item.localAt, createdAt],
      );
      return { ...item, seq: res.lastInsertRowId, createdAt, attempts: 0, status: 'pending', errorCode: null, errorMessage: null };
    },
    update: async (id, patch) => {
      const entries = Object.entries(patch).filter(([k]) => k in columns);
      if (entries.length === 0) return;
      const sets = entries.map(([k]) => `${columns[k]} = ?`).join(', ');
      const values = entries.map(([k, v]) => (k === 'payload' ? JSON.stringify(v) : (v as string | number | null)));
      await db.runAsync(`UPDATE queue SET ${sets} WHERE id = ?`, [...values, id]);
    },
    remove: async (id) => {
      await db.runAsync('DELETE FROM queue WHERE id = ?', [id]);
    },
  };
}
