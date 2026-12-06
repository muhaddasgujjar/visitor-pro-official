/// <reference types="node" />
import { DatabaseSync } from 'node:sqlite';

/**
 * expo-sqlite for Jest, on Node's own SQLite: the queue runs real SQL. Each database name is a file
 * that outlives an app restart in a test (like the phone's storage) until `wipeSqlite` (a fresh device).
 */
const files = new Map<string, DatabaseSync>();

export function wipeSqlite(): void {
  for (const db of files.values()) db.close();
  files.clear();
}

type Param = string | number | null;

export async function openDatabaseAsync(name: string) {
  let db = files.get(name);
  if (!db) {
    db = new DatabaseSync(':memory:');
    files.set(name, db);
  }
  const conn = db;
  return {
    // WAL does not apply to an in-memory database.
    execAsync: async (source: string) => void conn.exec(source.replace(/PRAGMA journal_mode = WAL;/, '')),
    runAsync: async (source: string, params: Param[] = []) => {
      const r = conn.prepare(source).run(...params);
      return { lastInsertRowId: Number(r.lastInsertRowid), changes: Number(r.changes) };
    },
    getAllAsync: async <T,>(source: string, params: Param[] = []) => conn.prepare(source).all(...params) as T[],
  };
}
