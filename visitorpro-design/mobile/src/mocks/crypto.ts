import { sha256Hex } from '@/lib/sha256';

/**
 * Stand-ins for the server's field encryption (PRD section 9: ID numbers encrypted at rest with a
 * per-organization key, compared by hash). The mock only needs the shape: a reversible value that is
 * not the plain number, and a hash for matching. The real backend uses a KMS key per organization.
 */
const keyFor = (orgId: string) => sha256Hex(`mock-key:${orgId}`);

export function encryptId(orgId: string, value: string): string {
  const key = keyFor(orgId);
  const bytes = Array.from(value, (ch, i) => (ch.charCodeAt(0) ^ key.charCodeAt(i % key.length)).toString(16).padStart(2, '0'));
  return `enc:v1:${bytes.join('')}`;
}

export function decryptId(orgId: string, cipher: string): string {
  const key = keyFor(orgId);
  const hex = cipher.replace(/^enc:v1:/, '').match(/../g) ?? [];
  return hex.map((h, i) => String.fromCharCode(parseInt(h, 16) ^ key.charCodeAt(i % key.length))).join('');
}

/** Hash of the digits only, so 35202-1234567-1 and 3520212345671 match. */
export function hashId(orgId: string, value: string): string {
  return sha256Hex(`${orgId}:${value.replace(/\D/g, '')}`);
}
