import { deleteDatabaseAsync, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import { keyPragma, localDatabaseKey } from './dbKey';

/**
 * Opens a SQLCipher database with the device key (Milestone 8). If the file cannot be read with that
 * key (the key was lost, e.g. a phone restored from a backup without its Keychain), the file is
 * unreadable for ever: it is deleted and made again, so offline work keeps going.
 */
export async function openEncryptedDatabase(name: string): Promise<SQLiteDatabase> {
  const key = keyPragma(await localDatabaseKey());
  const open = async () => {
    const db = await openDatabaseAsync(name);
    try {
      await db.execAsync(key);
      // SQLCipher reports a wrong key on the first read, not on PRAGMA key.
      await db.getAllAsync('SELECT count(*) FROM sqlite_master');
      return db;
    } catch (error) {
      // A file still open cannot be deleted.
      await db.closeAsync().catch(() => undefined);
      throw error;
    }
  };
  try {
    return await open();
  } catch {
    await deleteDatabaseAsync(name).catch(() => undefined);
    return open();
  }
}
