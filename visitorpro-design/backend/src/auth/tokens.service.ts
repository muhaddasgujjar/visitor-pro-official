import { createHmac, timingSafeEqual } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';

import { ENV, type Env } from '../config/env';
import { err } from '../common/errors';
import { randomToken, sha256Hex } from '../common/crypto';

export const ACCESS_TOKEN_SECONDS = 15 * 60;
export const REFRESH_TOKEN_DAYS = 30;
const ISSUER = 'visitorpro';
const AUDIENCE = 'visitorpro-app';

/** exp (seconds) is set on verified tokens; signing ignores it. */
export type AccessClaims = { userId: string; sessionId: string; exp?: number };

/**
 * Access tokens: 15-minute JWTs (HS256) naming the user and the sign-in (session). Every request also
 * checks the session is live, so revoking it takes effect at once. Refresh tokens: random, stored
 * only as SHA-256 hashes, rotated on each use (account.rotate_refresh).
 */
@Injectable()
export class TokensService {
  private readonly key: Buffer;

  constructor(@Inject(ENV) env: Env) {
    this.key = Buffer.from(env.JWT_SECRET, 'utf8');
  }

  private sign(data: string): Buffer {
    return createHmac('sha256', this.key).update(data).digest();
  }

  /** A compact JWT, HS256 (RFC 7519). */
  async signAccess(claims: AccessClaims, now = Date.now()): Promise<string> {
    const iat = Math.floor(now / 1000);
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(
      JSON.stringify({ sub: claims.userId, sid: claims.sessionId, iss: ISSUER, aud: AUDIENCE, iat, exp: iat + ACCESS_TOKEN_SECONDS }),
    ).toString('base64url');
    return `${header}.${payload}.${this.sign(`${header}.${payload}`).toString('base64url')}`;
  }

  async verifyAccess(header: string | undefined): Promise<AccessClaims> {
    const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const parts = token.split('.');
    if (parts.length !== 3) throw err.unauthorized();
    const [h, p, sig] = parts as [string, string, string];
    const expected = this.sign(`${h}.${p}`);
    const given = Buffer.from(sig, 'base64url');
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw err.unauthorized();
    try {
      const head = JSON.parse(Buffer.from(h, 'base64url').toString('utf8')) as { alg?: unknown };
      const claims = JSON.parse(Buffer.from(p, 'base64url').toString('utf8')) as Record<string, unknown>;
      const now = Math.floor(Date.now() / 1000);
      if (head.alg !== 'HS256' || claims.iss !== ISSUER || claims.aud !== AUDIENCE) throw new Error('claims');
      if (typeof claims.exp !== 'number' || claims.exp <= now) throw new Error('expired');
      if (typeof claims.sub !== 'string' || typeof claims.sid !== 'string') throw new Error('claims');
      return { userId: claims.sub, sessionId: claims.sid, exp: claims.exp };
    } catch {
      throw err.unauthorized();
    }
  }

  newRefreshToken(): { token: string; hash: string; expiresAt: Date } {
    const token = randomToken('rt_');
    return { token, hash: sha256Hex(token), expiresAt: new Date(Date.now() + REFRESH_TOKEN_DAYS * 86_400_000) };
  }
}
