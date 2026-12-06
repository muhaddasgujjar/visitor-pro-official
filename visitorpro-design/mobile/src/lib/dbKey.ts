import * as Crypto from 'expo-crypto';

import { secretStorage } from './secureStorage';

/**
 * Milestone 8, PRD section 9 ("ID numbers encrypted at rest"): the offline queue can hold a walk-in's
 * full ID number until it syncs, and the gate list holds visitor names. Both SQLite files are encrypted
 * with SQLCipher (expo-sqlite `useSQLCipher`), with a random 256-bit key made on first use and kept
 * only in secure storage (this device, while unlocked; never backed up).
 */
const KEY_NAME = 'vp.localDbKey';
let pending: Promise<string> | null = null;

export function localDatabaseKey(): Promise<string> {
  pending ??= (async () => {
    const saved = await secretStorage.get(KEY_NAME);
    if (saved && /^[0-9a-f]{64}$/.test(saved)) return saved;
    const key = (Crypto.randomUUID() + Crypto.randomUUID()).replace(/-/g, '').toLowerCase();
    await secretStorage.set(KEY_NAME, key);
    return key;
  })().catch((error: unknown) => {
    pending = null;
    throw error;
  });
  return pending;
}

/** The first statement on an encrypted database: a raw 256-bit key, so no slow key derivation on open. */
export function keyPragma(key: string): string {
  if (!/^[0-9a-f]{64}$/.test(key)) throw new Error('Bad database key');
  return `PRAGMA key = "x'${key}'";`;
}

/** Tests and restarts: forget the key held in memory (secure storage keeps it). */
export function resetDatabaseKeyMemory(): void {
  pending = null;
}
