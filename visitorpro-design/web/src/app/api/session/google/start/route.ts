/** POST: begins a Google sign-in (or connecting Google to the signed-in account); answers with Google's address. */
import { randomBytes } from 'node:crypto';

import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';

import { googleAuthUrl, googleClientId } from '~/lib/google';
import { GOOGLE_COOKIE, GOOGLE_COOKIE_SECONDS, cookieOptions, refusedCrossSite } from '~/lib/session-server';

export async function POST(req: NextRequest) {
  const refused = refusedCrossSite(req);
  if (refused) return refused;
  const clientId = googleClientId();
  if (!clientId) return Response.json({ code: 'not_found', message: 'Google sign-in is not set up' }, { status: 404 });
  const input = (await req.json().catch(() => ({}))) as { intent?: unknown };
  const intent = input.intent === 'connect' ? 'connect' : 'signIn';
  const state = randomBytes(24).toString('base64url');
  const nonce = randomBytes(24).toString('base64url');
  (await cookies()).set(GOOGLE_COOKIE, [intent, state, nonce].join('.'), cookieOptions(GOOGLE_COOKIE_SECONDS));
  // Behind the proxy only the browser knows the public address; Google accepts registered ones only.
  const origin = req.headers.get('origin') ?? req.nextUrl.origin;
  return Response.json({ url: googleAuthUrl({ clientId, origin, state, nonce }) });
}
