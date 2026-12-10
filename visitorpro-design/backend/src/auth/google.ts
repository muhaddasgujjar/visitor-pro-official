import { createPublicKey, verify, type JsonWebKey, type KeyObject } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';

import { ENV, type Env } from '../config/env';
import { err } from '../common/errors';

/** What the API takes from a verified Google ID token. */
export type GoogleIdentity = { subject: string; email: string; emailVerified: boolean; name: string };

export const GOOGLE_CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);
/** Clock difference allowed between Google and this server. */
const SKEW_SECONDS = 60;

type Jwk = JsonWebKey & { kid?: string };
/** Google's signing keys by kid. */
export type KeySource = (kid: string) => Promise<KeyObject | null>;

/** Google's published keys, kept for the time its Cache-Control allows (an hour if it says nothing). */
export function remoteKeys(fetchFn: typeof fetch = fetch): KeySource {
  let keys = new Map<string, KeyObject>();
  let until = 0;
  const load = async () => {
    const res = await fetchFn(GOOGLE_CERTS_URL, { signal: AbortSignal.timeout(5_000) });
    if (!res.ok) throw new Error(`Google certs answered ${res.status}`);
    const body = (await res.json()) as { keys?: Jwk[] };
    keys = new Map((body.keys ?? []).filter((k) => k.kid).map((k) => [k.kid!, createPublicKey({ key: k, format: 'jwk' })]));
    const maxAge = /max-age=(\d+)/.exec(res.headers.get('cache-control') ?? '')?.[1];
    until = Date.now() + (maxAge ? Number(maxAge) : 3600) * 1000;
  };
  return async (kid) => {
    // An unknown kid may be a key Google started using since: load once more.
    if (Date.now() > until || !keys.has(kid)) await load();
    return keys.get(kid) ?? null;
  };
}

const json = (part: string): Record<string, unknown> | null => {
  try {
    const v: unknown = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

/**
 * Verifies Google ID tokens (RS256 JWTs) the app got from Google's sign-in: the signature with
 * Google's keys, the issuer, the audience (one of GOOGLE_CLIENT_IDS) and the time window.
 * Tests swap `keys` for their own.
 */
@Injectable()
export class GoogleVerifier {
  keys: KeySource = remoteKeys();

  constructor(@Inject(ENV) private readonly env: Env) {}

  get configured(): boolean {
    return this.env.GOOGLE_CLIENT_IDS.length > 0;
  }

  async verify(idToken: unknown): Promise<GoogleIdentity> {
    if (!this.configured) throw err.of(503, 'google_not_configured', 'Google sign-in is not set up on this server');
    const bad = () => err.of(401, 'invalid_google_token', 'Google sign-in failed; try again');
    if (typeof idToken !== 'string' || idToken.length > 4096) throw bad();
    const parts = idToken.split('.');
    if (parts.length !== 3) throw bad();
    const header = json(parts[0]!);
    const claims = json(parts[1]!);
    if (!header || !claims || header.alg !== 'RS256' || typeof header.kid !== 'string') throw bad();

    let key: KeyObject | null;
    try {
      key = await this.keys(header.kid);
    } catch {
      throw err.of(503, 'google_unavailable', 'Could not reach Google; try again');
    }
    if (!key || !verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), key, Buffer.from(parts[2]!, 'base64url'))) throw bad();

    const now = Math.floor(Date.now() / 1000);
    const aud = claims.aud;
    const audOk = typeof aud === 'string' && this.env.GOOGLE_CLIENT_IDS.includes(aud);
    if (!ISSUERS.has(String(claims.iss)) || !audOk) throw bad();
    if (typeof claims.exp !== 'number' || claims.exp + SKEW_SECONDS < now) throw bad();
    if (typeof claims.iat === 'number' && claims.iat - SKEW_SECONDS > now) throw bad();
    if (typeof claims.sub !== 'string' || !claims.sub || typeof claims.email !== 'string') throw bad();
    return {
      subject: claims.sub,
      email: claims.email.toLowerCase(),
      emailVerified: claims.email_verified === true || claims.email_verified === 'true',
      name: typeof claims.name === 'string' && claims.name.trim() ? claims.name.trim().slice(0, 120) : claims.email.split('@')[0]!,
    };
  }
}
