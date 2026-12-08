/** POST: swaps the session cookie for a new access token, rotating the refresh token. */
import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';

import { SESSION_COOKIE, SESSION_MAX_AGE, callApi, cookieOptions, passError, refusedCrossSite, type ApiTokens } from '~/lib/session-server';

export async function POST(req: NextRequest) {
  const refused = refusedCrossSite(req);
  if (refused) return refused;
  const jar = await cookies();
  const refreshToken = jar.get(SESSION_COOKIE)?.value;
  if (!refreshToken) return Response.json({ code: 'unauthorized', message: 'Not signed in' }, { status: 401 });
  const res = await callApi(req, '/auth/refresh', { refreshToken });
  if (!res.ok) {
    // A used, expired or revoked token will not work again: forget it. Other failures keep it.
    if (res.status === 401 || res.status === 403) jar.set(SESSION_COOKIE, '', cookieOptions(0));
    return passError(res);
  }
  const tokens = (await res.json()) as ApiTokens;
  jar.set(SESSION_COOKIE, tokens.refreshToken, cookieOptions(SESSION_MAX_AGE));
  return Response.json({ accessToken: tokens.accessToken, expiresIn: tokens.expiresIn });
}
