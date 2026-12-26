/**
 * Server half of the browser session (the routes under /api/session).
 *
 * The refresh token never reaches page scripts: it lives in an httpOnly cookie scoped to
 * /api/session, SameSite=Strict, Secure outside development. The browser keeps only the short-lived
 * access token, in memory. These routes swap the cookie for a new access token (rotating the refresh
 * token each time, as the API requires) and end the session on sign-out.
 *
 * Cross-site requests are refused: every call must carry the X-VisitorPro header (a page on another
 * site cannot add it without a CORS preflight this app never answers) and, when the browser says
 * where the request came from (Sec-Fetch-Site), it must be this site.
 */
import { randomUUID } from 'node:crypto';

import type { NextRequest } from 'next/server';

import { serverApiUrl } from './config';

export const SESSION_COOKIE = 'vp_session';
export const SESSION_HEADER = 'x-visitorpro';
/** What a Google sign-in under way must match: its purpose, state and nonce. */
export const GOOGLE_COOKIE = 'vp_google';
export const GOOGLE_COOKIE_SECONDS = 600;
const COOKIE_PATH = '/api/session';
const REFRESH_TOKEN_DAYS = 30; // as the API's REFRESH_TOKEN_DAYS

export type ApiTokens = { accessToken: string; refreshToken: string; expiresIn: number };

export function refusedCrossSite(req: NextRequest): Response | null {
  const site = req.headers.get('sec-fetch-site');
  if (req.headers.get(SESSION_HEADER) !== '1' || (site !== null && site !== 'same-origin')) {
    return Response.json({ code: 'forbidden', message: 'Cross-site request refused' }, { status: 403 });
  }
  return null;
}

export function cookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV !== 'development' && process.env.NODE_ENV !== 'test',
    sameSite: 'strict' as const,
    path: COOKIE_PATH,
    maxAge: maxAgeSeconds,
  };
}

export const SESSION_MAX_AGE = REFRESH_TOKEN_DAYS * 86_400;

/** Calls the API from the server, passing on the caller's address for the API's rate limits. */
export async function callApi(req: NextRequest, path: string, body: unknown, accessToken?: string | null): Promise<Response> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'Idempotency-Key': randomUUID(),
  };
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) headers['X-Forwarded-For'] = forwarded;
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  try {
    return await fetch(`${serverApiUrl()}${path}`, { method: 'POST', headers, body: JSON.stringify(body), cache: 'no-store' });
  } catch {
    return Response.json({ code: 'network', message: 'The VisitorPro API could not be reached' }, { status: 502 });
  }
}

/** Passes an API error through unchanged ({code, message} and status), keeping Retry-After. */
export async function passError(res: Response): Promise<Response> {
  const headers: Record<string, string> = {};
  const retry = res.headers.get('retry-after');
  if (retry) headers['Retry-After'] = retry;
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    body = { code: 'unknown', message: `Request failed with ${res.status}` };
  }
  return Response.json(body, { status: res.status, headers });
}
