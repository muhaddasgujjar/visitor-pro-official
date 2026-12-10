/** Sign-in with Google: token checks, new accounts, no takeover by email, connecting from the profile. */
import { usernameFrom } from '../src/auth/auth.service';
import { googleToken, newAccount, sqlAs, startApp, uniqueName, type TestApp } from './helpers';

let t: TestApp;
beforeAll(async () => {
  t = await startApp();
});
afterAll(() => t.close());

const google = (idToken: string) => t.call('POST', '/auth/google', { body: { idToken } });

describe('POST /auth/google', () => {
  it('makes an account for a new Google user, then signs in to it', async () => {
    const sub = `g-${uniqueName()}`;
    const email = `${uniqueName('gul')}@gmail.com`;
    const first = await google(googleToken(t, { sub, email: email.toUpperCase(), name: 'Gul Ahmed' }));
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ created: true, user: { name: 'Gul Ahmed', email, username: email.split('@')[0] } });
    const me = await t.call('GET', '/me', { token: first.body.tokens.accessToken });
    expect(me.body.id).toBe(first.body.user.id);

    const again = await google(googleToken(t, { sub, email }));
    expect(again.status).toBe(200);
    expect(again.body).toMatchObject({ created: false, user: { id: first.body.user.id } });

    // No usable password: a password login with anything fails.
    const login = await t.call('POST', '/auth/login', { body: { username: first.body.user.username, password: 'nopw_' } });
    expect(login.status).toBe(401);
  });

  it('never takes over an existing account by its email; the owner connects Google instead', async () => {
    const owner = await newAccount(t);
    const email = `${owner.username}@example.com`;
    const sub = `g-${uniqueName()}`;
    const res = await google(googleToken(t, { sub, email }));
    expect([res.status, res.body.code]).toEqual([409, 'account_exists']);

    const connect = await t.call('POST', '/me/google', { token: owner.token, body: { idToken: googleToken(t, { sub, email }) } });
    expect(connect.status).toBe(204);
    // Again is fine.
    expect((await t.call('POST', '/me/google', { token: owner.token, body: { idToken: googleToken(t, { sub, email }) } })).status).toBe(204);
    const signIn = await google(googleToken(t, { sub, email }));
    expect(signIn.body).toMatchObject({ created: false, user: { id: owner.id } });

    // The same Google account cannot be connected to someone else.
    const other = await newAccount(t);
    const taken = await t.call('POST', '/me/google', { token: other.token, body: { idToken: googleToken(t, { sub, email }) } });
    expect([taken.status, taken.body.code]).toEqual([409, 'identity_taken']);
  });

  it('refuses tokens that are forged, for another app, expired or with an unverified email', async () => {
    const good = googleToken(t);
    const [h, p] = good.split('.');
    const forged = `${h}.${p}.${Buffer.from('nope').toString('base64url')}`;
    for (const idToken of [
      forged,
      googleToken(t, { aud: 'someone-else.apps.googleusercontent.com' }),
      googleToken(t, { iss: 'https://evil.example.com' }),
      googleToken(t, { exp: Math.floor(Date.now() / 1000) - 600 }),
      googleToken(t, {}, 'unknown-kid'),
      'not-a-jwt',
    ]) {
      const res = await google(idToken);
      expect([res.status, res.body.code]).toEqual([401, 'invalid_google_token']);
    }
    const unverified = await google(googleToken(t, { email_verified: false }));
    expect([unverified.status, unverified.body.code]).toEqual([400, 'google_email_unverified']);
  });

  it('answers 503 when the server has no Google client IDs', async () => {
    const bare = await startApp({ GOOGLE_CLIENT_IDS: '' });
    try {
      const res = await bare.call('POST', '/auth/google', { body: { idToken: googleToken(t) } });
      expect([res.status, res.body.code]).toEqual([503, 'google_not_configured']);
    } finally {
      await bare.close();
    }
  });

  it('keeps identities private to their owner', async () => {
    const res = await google(googleToken(t));
    const rows = await sqlAs('app', (c) => c.query('select * from account.identities'));
    expect(rows.rows).toEqual([]);
    expect(res.status).toBe(200);
  });
});

describe('usernameFrom', () => {
  it('takes the email local part, cleaned, with digits when taken', () => {
    expect(usernameFrom('Sara.Qureshi+gate@gmail.com', 0)).toBe('sara.qureshigate');
    expect(usernameFrom('ab@x.com', 0)).toBe('userab');
    expect(usernameFrom('_.x.y_@x.com', 0)).toBe('x.y');
    expect(usernameFrom('_x_@x.com', 0)).toBe('userx');
    expect(usernameFrom('sara@x.com', 2)).toMatch(/^sara\.\d{3,4}$/);
    expect(usernameFrom(`${'a'.repeat(40)}@x.com`, 3).length).toBeLessThanOrEqual(30);
  });
});
