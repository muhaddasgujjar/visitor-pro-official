/** POST: finishes what /google/start began, with the ID token Google sent back. */
import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';

import { nonceOf } from '~/lib/google';
import { GOOGLE_COOKIE, SESSION_COOKIE, SESSION_MAX_AGE, callApi, cookieOptions, passError, refusedCrossSite, type ApiTokens } from '~/lib/session-server';

export async function POST(req: NextRequest) {
  const refused = refusedCrossSite(req);
  if (refused) return refused;
  const jar = await cookies();
  const [intent, state, nonce] = (jar.get(GOOGLE_COOKIE)?.value ?? '').split('.');
  jar.set(GOOGLE_COOKIE, '', cookieOptions(0)); // One try per start.
  const input = (await req.json().catch(() => ({}))) as { idToken?: unknown; state?: unknown };
  const idToken = typeof input.idToken === 'string' ? input.idToken : '';
  if (!state || !nonce || input.state !== state || nonceOf(idToken) !== nonce) {
    return Response.json({ code: 'invalid_google_token', message: 'Google sign-in failed; try again' }, { status: 401 });
  }
  if (intent === 'connect') {
    const access = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? null;
    const res = await callApi(req, '/me/google', { idToken }, access);
    return res.ok ? Response.json({ connected: true }) : passError(res);
  }
  const res = await callApi(req, '/auth/google', { idToken });
  if (!res.ok) return passError(res);
  const { user, tokens } = (await res.json()) as { user: unknown; tokens: ApiTokens };
  jar.set(SESSION_COOKIE, tokens.refreshToken, cookieOptions(SESSION_MAX_AGE));
  return Response.json({ user, accessToken: tokens.accessToken, expiresIn: tokens.expiresIn });
}
