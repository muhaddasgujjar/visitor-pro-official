/// <reference types="node" />
import { DatabaseSync } from 'node:sqlite';

/**
 * expo-sqlite for Jest, on Node's own SQLite: the queue runs real SQL. Each database name is a file
 * that outlives an app restart in a test (like the phone's storage) until `wipeSqlite` (a fresh device).
 */
const files = new Map<string, DatabaseSync>();
/** The SQLCipher key each file was created with: opening it with another key fails, as on the phone. */
export const sqliteKeys = new Map<string, string>();

export function wipeSqlite(): void {
  for (const db of files.values()) db.close();
  files.clear();
  sqliteKeys.clear();
}

type Param = string | number | null;

export async function deleteDatabaseAsync(name: string): Promise<void> {
  files.get(name)?.close();
  files.delete(name);
  sqliteKeys.delete(name);
}

export async function openDatabaseAsync(name: string) {
  let db = files.get(name);
  if (!db) {
    db = new DatabaseSync(':memory:');
    files.set(name, db);
  }
  const conn = db;
  return {
    // WAL does not apply to an in-memory database.
    execAsync: async (source: string) => {
      const key = /^PRAGMA key = "x'([0-9a-f]{64})'";$/.exec(source.trim())?.[1];
      if (key) {
        const known = sqliteKeys.get(name);
        if (known && known !== key) throw new Error('file is not a database');
        sqliteKeys.set(name, key);
        return;
      }
      conn.exec(source.replace(/PRAGMA journal_mode = WAL;/, ''));
    },
    runAsync: async (source: string, params: Param[] = []) => {
      const r = conn.prepare(source).run(...params);
      return { lastInsertRowId: Number(r.lastInsertRowid), changes: Number(r.changes) };
    },
    getAllAsync: async <T,>(source: string, params: Param[] = []) => conn.prepare(source).all(...params) as T[],
    // The file stays (in memory) for the next open, as it would on disk.
    closeAsync: async () => undefined,
  };
}
