import argon2 from 'argon2';

/** Argon2id with the OWASP baseline (19 MiB, 2 passes, 1 lane). */
const OPTIONS = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

export const MIN_PASSWORD = 8;
export const MAX_PASSWORD = 200;

export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, OPTIONS);
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

let dummy: Promise<string> | null = null;
/** Verifies against a throwaway hash, so an unknown username takes as long as a wrong password. */
export async function burnVerify(password: string): Promise<void> {
  dummy ??= hashPassword('visitorpro-timing-equalizer');
  await verifyPassword(await dummy, password);
}
