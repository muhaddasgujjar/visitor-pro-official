/** POST: sign in (sets the session cookie). DELETE: sign out (ends the API session, clears the cookie). */
import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';

import { SESSION_COOKIE, SESSION_MAX_AGE, callApi, cookieOptions, passError, refusedCrossSite, type ApiTokens } from '~/lib/session-server';

export async function POST(req: NextRequest) {
  const refused = refusedCrossSite(req);
  if (refused) return refused;
  let input: { username?: unknown; password?: unknown };
  try {
    input = (await req.json()) as typeof input;
  } catch {
    return Response.json({ code: 'validation', message: 'Send a username and password' }, { status: 400 });
  }
  const res = await callApi(req, '/auth/login', { username: input.username, password: input.password });
  if (!res.ok) return passError(res);
  const { user, tokens } = (await res.json()) as { user: unknown; tokens: ApiTokens };
  (await cookies()).set(SESSION_COOKIE, tokens.refreshToken, cookieOptions(SESSION_MAX_AGE));
  return Response.json({ user, accessToken: tokens.accessToken, expiresIn: tokens.expiresIn });
}

export async function DELETE(req: NextRequest) {
  const refused = refusedCrossSite(req);
  if (refused) return refused;
  const jar = await cookies();
  const refreshToken = jar.get(SESSION_COOKIE)?.value;
  const access = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? null;
  // Best effort: the cookie is cleared even if the API cannot be reached.
  if (refreshToken && access) await callApi(req, '/auth/logout', { refreshToken }, access);
  jar.set(SESSION_COOKIE, '', cookieOptions(0));
  return new Response(null, { status: 204 });
}
