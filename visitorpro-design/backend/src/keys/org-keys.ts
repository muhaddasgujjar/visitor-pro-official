/**
 * Per-organization keys (contract sections 9 and 10).
 *
 * - ID numbers: envelope encryption. Each organization has a random 32-byte data key, stored wrapped
 *   (AES-256-GCM) by a key derived from MASTER_KEY. A ciphertext names the data key it was made with,
 *   so a retired key still decrypts old rows. Matching (duplicates, watchlist) uses a keyed HMAC of the
 *   normalized number, with a key per organization, never the number.
 * - QR passes: an Ed25519 key pair per organization; the private key is stored wrapped, the public key
 *   is published by kid (GET /passes/keys, B3) so keys rotate without breaking passes already sent.
 *
 * Works on any Drizzle database or transaction (the API's request transaction, or the seed's owner
 * connection), so the seed encrypts exactly as the API does.
 */
import { createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, sign, verify, type KeyObject } from 'node:crypto';

import { sql, type SQL } from 'drizzle-orm';

import { decrypt, deriveKey, encrypt, hmacHex } from '../common/crypto';

export type Executor = { execute: (query: SQL) => Promise<{ rows: Record<string, unknown>[] }> };

type Purpose = 'id_data' | 'pass_signing';
type StoredKey = { kid: string; wrapped: Buffer; publicKey: string | null };

const MASK = '·';
const CNIC = /^\d{5}-\d{7}-\d$/;

/** Upper-case letters and digits only: "35202-1234567-1" and "3520212345671" match. */
export function normalizeIdNumber(value: string): string {
  return value.replace(/[^0-9A-Za-z]/g, '').toUpperCase();
}

/**
 * The masked form shown everywhere (mobile src/lib/validation.ts maskIdNumber): a CNIC as
 * ·····-·······-NNNN, anything else as dots and its last four characters.
 */
export function maskIdNumber(value: string): string {
  const trimmed = value.trim();
  if (CNIC.test(trimmed)) return `${MASK.repeat(5)}-${MASK.repeat(7)}-${trimmed.replace(/\D/g, '').slice(-4)}`;
  const chars = normalizeIdNumber(trimmed);
  if (chars.length <= 4) return MASK.repeat(chars.length);
  return MASK.repeat(chars.length - 4) + chars.slice(-4);
}

export type QrPayload = { org: string; pass: string; site: string; nbf: number; exp: number };
/** An equipment pass's QR (shown on the pass; the gate finds it by number, it does not expire). */
export type EquipmentQrPayload = { org: string; equipment: string; iat: number };

export class OrgKeys {
  private readonly wrapKey: Buffer;
  private readonly cache = new Map<string, Buffer | KeyObject>();

  constructor(private readonly masterKey: string) {
    this.wrapKey = deriveKey(masterKey, 'org-key-wrap');
  }

  // ----- ID numbers -----

  /** Encrypts an ID number with the organization's current data key; returns what a row stores. */
  async protectId(db: Executor, orgId: string, idNumber: string): Promise<{ cipher: Buffer; hash: string; masked: string }> {
    const { kid, key } = await this.currentDataKey(db, orgId);
    const kidBytes = Buffer.from(kid, 'utf8');
    const body = encrypt(key, Buffer.from(idNumber.trim(), 'utf8'), `${orgId}:id:${kid}`);
    return { cipher: Buffer.concat([Buffer.from([kidBytes.length]), kidBytes, body]), hash: this.idHash(orgId, idNumber), masked: maskIdNumber(idNumber) };
  }

  async revealId(db: Executor, orgId: string, cipher: Buffer): Promise<string> {
    const length = cipher[0] ?? 0;
    const kid = cipher.subarray(1, 1 + length).toString('utf8');
    const key = await this.dataKeyByKid(db, orgId, kid);
    return decrypt(key, cipher.subarray(1 + length), `${orgId}:id:${kid}`).toString('utf8');
  }

  /** Keyed HMAC of the normalized number, per organization: equal numbers match, nothing leaks across orgs. */
  idHash(orgId: string, idNumber: string): string {
    return hmacHex(deriveKey(this.masterKey, `id-hash:${orgId}`), normalizeIdNumber(idNumber));
  }

  // ----- QR pass tokens -----

  /** base64url(header).base64url(payload).base64url(Ed25519 signature over the first two parts). */
  async signQr(db: Executor, orgId: string, payload: QrPayload | EquipmentQrPayload): Promise<{ token: string; kid: string }> {
    const { kid, privateKey } = await this.currentSigningKey(db, orgId);
    const part = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url');
    const signingInput = `${part({ alg: 'EdDSA', kid })}.${part(payload)}`;
    const signature = sign(null, Buffer.from(signingInput), privateKey).toString('base64url');
    return { token: `${signingInput}.${signature}`, kid };
  }

  /**
   * The organization's signing public keys by kid (raw 32-byte Ed25519 keys, base64url), oldest first.
   * The live key is made first if the organization has none yet, so a gate can sync keys before the
   * first pass is issued.
   */
  async publicKeys(db: Executor, orgId: string): Promise<{ kid: string; publicKey: string; createdAt: Date; retiredAt: Date | null }[]> {
    await this.currentSigningKey(db, orgId);
    const { rows } = await db.execute(
      sql`select kid, public_key, created_at, retired_at from org_keys where org_id = ${orgId} and purpose = 'pass_signing' order by created_at, kid`,
    );
    const date = (v: unknown) => (v === null || v === undefined ? null : v instanceof Date ? v : new Date(String(v)));
    return rows.map((r) => ({ kid: String(r.kid), publicKey: String(r.public_key), createdAt: date(r.created_at)!, retiredAt: date(r.retired_at) }));
  }

  // ----- one-time pass codes -----

  /**
   * Keyed HMAC of an invite's six-digit gate code, per organization. Only the hash is stored: the
   * code reaches the visitor in the invite message and is looked up by hash at the gate.
   */
  passCodeHash(orgId: string, code: string): string {
    return hmacHex(deriveKey(this.masterKey, `pass-code:${orgId}`), code.trim());
  }

  // ----- internals -----

  private unwrap(orgId: string, purpose: Purpose, k: StoredKey): Buffer {
    return decrypt(this.wrapKey, k.wrapped, `${orgId}:${purpose}:${k.kid}`);
  }

  private async currentDataKey(db: Executor, orgId: string): Promise<{ kid: string; key: Buffer }> {
    const stored = await this.current(db, orgId, 'id_data', () => ({ raw: randomBytes(32), publicKey: null }));
    const cacheKey = `${orgId}:${stored.kid}`;
    let key = this.cache.get(cacheKey) as Buffer | undefined;
    if (!key) {
      key = this.unwrap(orgId, 'id_data', stored);
      this.cache.set(cacheKey, key);
    }
    return { kid: stored.kid, key };
  }

  private async dataKeyByKid(db: Executor, orgId: string, kid: string): Promise<Buffer> {
    const cacheKey = `${orgId}:${kid}`;
    const cached = this.cache.get(cacheKey) as Buffer | undefined;
    if (cached) return cached;
    const { rows } = await db.execute(sql`select kid, wrapped, public_key from org_keys where org_id = ${orgId} and purpose = 'id_data' and kid = ${kid}`);
    const row = rows[0];
    if (!row) throw new Error('The data key of this ciphertext is not available');
    const key = this.unwrap(orgId, 'id_data', { kid, wrapped: row.wrapped as Buffer, publicKey: null });
    this.cache.set(cacheKey, key);
    return key;
  }

  private async currentSigningKey(db: Executor, orgId: string): Promise<{ kid: string; privateKey: KeyObject }> {
    const stored = await this.current(db, orgId, 'pass_signing', () => {
      const pair = generateKeyPairSync('ed25519');
      const raw = pair.privateKey.export({ format: 'der', type: 'pkcs8' });
      const publicKey = (pair.publicKey.export({ format: 'jwk' }).x ?? '') as string;
      return { raw, publicKey };
    });
    const cacheKey = `${orgId}:${stored.kid}`;
    let privateKey = this.cache.get(cacheKey) as KeyObject | undefined;
    if (!privateKey) {
      privateKey = createPrivateKey({ key: this.unwrap(orgId, 'pass_signing', stored), format: 'der', type: 'pkcs8' });
      this.cache.set(cacheKey, privateKey);
    }
    return { kid: stored.kid, privateKey };
  }

  /** The live key of a purpose, made on first use. Two first uses at once: one insert wins, both read it. */
  private async current(db: Executor, orgId: string, purpose: Purpose, make: () => { raw: Buffer; publicKey: string | null }): Promise<StoredKey> {
    const read = async () => {
      const { rows } = await db.execute(
        sql`select kid, wrapped, public_key from org_keys where org_id = ${orgId} and purpose = ${purpose} and retired_at is null`,
      );
      const r = rows[0];
      return r ? { kid: String(r.kid), wrapped: r.wrapped as Buffer, publicKey: (r.public_key as string | null) ?? null } : null;
    };
    const existing = await read();
    if (existing) return existing;
    const { raw, publicKey } = make();
    const kid = randomBytes(8).toString('base64url');
    const wrapped = encrypt(this.wrapKey, raw, `${orgId}:${purpose}:${kid}`);
    await db.execute(sql`
      insert into org_keys (org_id, purpose, kid, wrapped, public_key) values (${orgId}, ${purpose}, ${kid}, ${wrapped}, ${publicKey})
      on conflict (org_id, purpose) where retired_at is null do nothing`);
    const made = await read();
    if (!made) throw new Error('Could not create an organization key');
    return made;
  }
}

/** Verifies a QR token with a raw Ed25519 public key (base64url); returns the payload or null. Used by tests and B3. */
export function verifyQr(token: string, publicKeyB64u: string): (QrPayload & { kid: string }) | null {
  const [h, p, s] = token.split('.');
  if (!h || !p || !s) return null;
  const key = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: publicKeyB64u }, format: 'jwk' });
  if (!verify(null, Buffer.from(`${h}.${p}`), key, Buffer.from(s, 'base64url'))) return null;
  const header = JSON.parse(Buffer.from(h, 'base64url').toString('utf8')) as { kid: string };
  return { ...(JSON.parse(Buffer.from(p, 'base64url').toString('utf8')) as QrPayload), kid: header.kid };
}
