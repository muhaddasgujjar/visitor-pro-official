/**
 * Sign in with Google by redirect (OpenID Connect, response_type=id_token): no Google script runs in
 * the console and there is no client secret. The API verifies the ID token (signature, audience, time);
 * the nonce ties it to the browser that asked, so a token taken from elsewhere is refused.
 */
export type GoogleIntent = 'signIn' | 'connect';

export const GOOGLE_CALLBACK = '/sign-in/google';

/** The console's public OAuth client id; without one, nothing about Google is shown. */
export function googleClientId(): string | null {
  return process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || null;
}

export function googleAuthUrl({ clientId, origin, state, nonce }: { clientId: string; origin: string; state: string; nonce: string }): string {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${origin}${GOOGLE_CALLBACK}`,
    response_type: 'id_token',
    scope: 'openid email profile',
    prompt: 'select_account',
    state,
    nonce,
  }).toString();
  return url.toString();
}

/** The nonce inside an ID token. Read, not verified: the API verifies the token itself. */
export function nonceOf(idToken: string): string | null {
  try {
    const claims = JSON.parse(Buffer.from(idToken.split('.')[1] ?? '', 'base64url').toString('utf8')) as { nonce?: unknown };
    return typeof claims.nonce === 'string' ? claims.nonce : null;
  } catch {
    return null;
  }
}
