/** Auth (contract section 6): lockout, refresh rotation with reuse detection, member_disabled, password reset. */
import { LOCKOUT_AFTER } from '../src/auth/auth.service';
import { freshOrg, newAccount, sqlAs, startApp, uniqueName, type TestApp } from './helpers';

let t: TestApp;
beforeAll(async () => {
  t = await startApp();
});
afterAll(() => t.close());

const login = (username: string, password: string) => t.call('POST', '/auth/login', { body: { username, password } });
const refresh = (refreshToken: string) => t.call('POST', '/auth/refresh', { body: { refreshToken } });
const me = (token: string) => t.call('GET', '/me', { token });

describe('sign-up and log-in', () => {
  it('signs up, then logs in with a case-insensitive username', async () => {
    const username = uniqueName('new');
    const res = await t.call('POST', '/auth/signup', {
      body: { username: username.toUpperCase(), email: `${username}@Example.com`, password: 'password123', name: '  Nadia Khan ', phone: '+92 300 0000000' },
    });
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ username, email: `${username}@example.com`, name: 'Nadia Khan', phone: '+92 300 0000000', title: null });
    expect(res.body.tokens.expiresIn).toBe(900);
    const again = await login(username.toUpperCase(), 'password123');
    expect(again.status).toBe(200);
    expect((await me(again.body.tokens.accessToken)).body.username).toBe(username);
  });

  it('refuses a taken username or email, and bad input', async () => {
    const taken = await t.call('POST', '/auth/signup', { body: { username: 'sara.qureshi', email: 'new@example.com', password: 'password123', name: 'X' } });
    expect(taken.body.code).toBe('username_taken');
    const email = await t.call('POST', '/auth/signup', { body: { username: uniqueName(), email: 'saraqureshi@example.com', password: 'password123', name: 'X' } });
    expect(email.body.code).toBe('email_taken');
    for (const body of [
      { username: 'ab', email: 'a@example.com', password: 'password123', name: 'X' },
      { username: uniqueName(), email: 'not-an-email', password: 'password123', name: 'X' },
      { username: uniqueName(), email: 'a@example.com', password: 'short', name: 'X' },
      { username: uniqueName(), email: 'a@example.com', password: 'password123', name: '   ' },
    ]) {
      const res = await t.call('POST', '/auth/signup', { body });
      expect([res.status, res.body.code]).toEqual([400, 'validation']);
    }
  });

  it('says nothing about which part was wrong', async () => {
    const unknown = await login('nobody.here', 'visitorpro');
    const wrong = await login('kamran.butt', 'not-the-password');
    expect([unknown.status, unknown.body]).toEqual([401, { code: 'unauthorized', message: 'Wrong username or password' }]);
    expect([wrong.status, wrong.body]).toEqual([401, { code: 'unauthorized', message: 'Wrong username or password' }]);
  });

  it('rejects requests without a valid access token', async () => {
    expect((await t.call('GET', '/me')).body.code).toBe('unauthorized');
    expect((await me('not.a.token')).status).toBe(401);
    const real = (await t.signIn('maryam.noor')).tokens.accessToken;
    const [h, p] = real.split('.');
    const forged = `${h}.${Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p!, 'base64url').toString()), sub: '00000000-0000-4000-8000-000000000000' })).toString('base64url')}.${real.split('.')[2]}`;
    expect((await me(forged)).status).toBe(401);
  });
});

describe('lockout', () => {
  it('locks on the fifth wrong password (423), even for the right one, until a reset', async () => {
    const p = await newAccount(t);
    for (let i = 1; i < LOCKOUT_AFTER; i++) expect((await login(p.username, 'wrong-password')).status).toBe(401);
    const fifth = await login(p.username, 'wrong-password');
    expect([fifth.status, fifth.body.code]).toEqual([423, 'locked_out']);
    expect((await login(p.username, 'password123')).body.code).toBe('locked_out');

    await t.call('POST', '/auth/password/forgot', { body: { email: `${p.username}@example.com` } });
    const token = /token=([\w-]+)/.exec(t.mailer.outbox.at(-1)!.text)![1]!;
    expect((await t.call('POST', '/auth/password/reset', { body: { token, newPassword: 'brand-new-pass' } })).status).toBe(204);
    expect((await login(p.username, 'brand-new-pass')).status).toBe(200);
  });

  it('starts counting again after a right password', async () => {
    const p = await newAccount(t);
    for (let i = 1; i < LOCKOUT_AFTER; i++) await login(p.username, 'wrong-password');
    expect((await login(p.username, 'password123')).status).toBe(200);
    expect((await login(p.username, 'wrong-password')).status).toBe(401);
  });
});

describe('refresh rotation', () => {
  it('rotates: the new token works, the used one does not', async () => {
    const p = await newAccount(t);
    const first = await refresh(p.refreshToken);
    expect(first.status).toBe(200);
    expect(first.body.refreshToken).not.toBe(p.refreshToken);
    expect((await me(first.body.accessToken)).status).toBe(200);
    const second = await refresh(first.body.refreshToken);
    expect(second.status).toBe(200);
  });

  it('revokes the whole family when a used token comes back', async () => {
    const p = await newAccount(t);
    const rotated = await refresh(p.refreshToken);
    // Someone replays the old token: the family ends, including the newest tokens.
    const reuse = await refresh(p.refreshToken);
    expect([reuse.status, reuse.body.code]).toEqual([401, 'unauthorized']);
    expect((await refresh(rotated.body.refreshToken)).status).toBe(401);
    expect((await me(rotated.body.accessToken)).status).toBe(401);
    expect((await me(p.token)).status).toBe(401);
    // Other sign-ins of the account are not touched.
    const other = await t.signIn(p.username, 'password123');
    expect((await me(other.tokens.accessToken)).status).toBe(200);
  });

  it('refuses an unknown token', async () => {
    expect((await refresh('rt_made-up-token')).status).toBe(401);
  });

  it('keeps tokens as hashes only', async () => {
    const p = await newAccount(t);
    const stored = await sqlAs('owner', (c) => c.query('select token_hash from account.refresh_tokens where user_id = $1', [p.id]));
    expect(stored.rows).toHaveLength(1);
    expect(stored.rows[0].token_hash).not.toContain(p.refreshToken);
    expect(stored.rows[0].token_hash).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('log-out and passwords', () => {
  it('logs out: the access and refresh tokens stop working', async () => {
    const p = await newAccount(t);
    expect((await t.call('POST', '/auth/logout', { token: p.token, body: { refreshToken: p.refreshToken } })).status).toBe(204);
    expect((await me(p.token)).status).toBe(401);
    expect((await refresh(p.refreshToken)).status).toBe(401);
  });

  it('changes the password and ends the other sign-ins', async () => {
    const p = await newAccount(t);
    const other = await t.signIn(p.username, 'password123');
    const wrong = await t.call('POST', '/auth/change-password', { token: p.token, body: { currentPassword: 'nope-nope', newPassword: 'another-pass' } });
    expect([wrong.status, wrong.body.code]).toEqual([400, 'wrong_password']);
    const ok = await t.call('POST', '/auth/change-password', { token: p.token, body: { currentPassword: 'password123', newPassword: 'another-pass' } });
    expect(ok.status).toBe(204);
    expect((await me(p.token)).status).toBe(200);
    expect((await me(other.tokens.accessToken)).status).toBe(401);
    expect((await login(p.username, 'another-pass')).status).toBe(200);
  });

  it('answers 202 whether or not the email has an account, and limits requests per email', async () => {
    const before = t.mailer.outbox.length;
    expect((await t.call('POST', '/auth/password/forgot', { body: { email: 'nobody@example.com' } })).status).toBe(202);
    expect(t.mailer.outbox.length).toBe(before);
    const p = await newAccount(t);
    const email = `${p.username}@example.com`;
    for (let i = 0; i < 3; i++) expect((await t.call('POST', '/auth/password/forgot', { body: { email } })).status).toBe(202);
    const fourth = await t.call('POST', '/auth/password/forgot', { body: { email: email.toUpperCase() } });
    expect([fourth.status, fourth.body.code]).toEqual([429, 'rate_limited']);
    expect(fourth.headers['retry-after']).toBeDefined();
    expect(t.mailer.outbox.filter((m) => m.to === email)).toHaveLength(3);
    expect((await t.call('POST', '/auth/password/forgot', { body: { email: 'bad' } })).body.code).toBe('validation');
  });

  it('takes a username too: mails the account email, and an unknown username gets the same 202', async () => {
    const before = t.mailer.outbox.length;
    expect((await t.call('POST', '/auth/password/forgot', { body: { username: 'no.such.user' } })).status).toBe(202);
    expect(t.mailer.outbox.length).toBe(before);
    const p = await newAccount(t);
    expect((await t.call('POST', '/auth/password/forgot', { body: { username: ` ${p.username.toUpperCase()} ` } })).status).toBe(202);
    const mail = t.mailer.outbox.at(-1)!;
    expect(mail.to).toBe(`${p.username}@example.com`);
    const token = /token=([\w-]+)/.exec(mail.text)![1]!;
    expect((await t.call('POST', '/auth/password/reset', { body: { token, newPassword: 'by-username-1' } })).status).toBe(204);
    expect((await login(p.username, 'by-username-1')).status).toBe(200);
    // One of the two, not both and not neither.
    expect((await t.call('POST', '/auth/password/forgot', { body: {} })).body.code).toBe('validation');
    expect((await t.call('POST', '/auth/password/forgot', { body: { username: p.username, email: `${p.username}@example.com` } })).body.code).toBe('validation');
  });

  it('resets once with a 30-minute link and ends every session', async () => {
    const p = await newAccount(t);
    await t.call('POST', '/auth/password/forgot', { body: { email: `${p.username}@example.com` } });
    const mail = t.mailer.outbox.at(-1)!;
    expect(mail.text).toMatch(/visitorpro:\/\/reset-password\?token=reset_/);
    const token = /token=([\w-]+)/.exec(mail.text)![1]!;
    // A branded HTML email with a button, and the page that button opens hands the token to the app.
    expect(mail.subject).toBe('Reset your VisitorPro password');
    expect(mail.html).toContain('Choose a new password');
    const page = await t.call('GET', `/reset-password?token=${token}`);
    expect([page.status, page.headers['content-type']]).toEqual([200, expect.stringContaining('text/html')]);
    expect(page.text).toContain(`visitorpro://reset-password?token=${token}`);
    expect((await t.call('GET', '/reset-password?token=%3Cscript%3E')).status).toBe(404);
    expect((await t.call('POST', '/auth/password/reset', { body: { token, newPassword: 'reset-pass-1' } })).status).toBe(204);
    expect((await me(p.token)).status).toBe(401);
    expect((await refresh(p.refreshToken)).status).toBe(401);
    const again = await t.call('POST', '/auth/password/reset', { body: { token, newPassword: 'reset-pass-2' } });
    expect([again.status, again.body.code]).toEqual([400, 'invalid_reset_link']);
    expect((await t.call('POST', '/auth/password/reset', { body: { token: 'reset_unknown', newPassword: 'reset-pass-2' } })).body.code).toBe('invalid_reset_link');
    // An expired link does not work either.
    await t.call('POST', '/auth/password/forgot', { body: { email: `${p.username}@example.com` } });
    const late = /token=([\w-]+)/.exec(t.mailer.outbox.at(-1)!.text)![1]!;
    await sqlAs('owner', (c) => c.query("update account.password_resets set expires_at = now() - interval '1 second' where user_id = $1 and used_at is null", [p.id]));
    expect((await t.call('POST', '/auth/password/reset', { body: { token: late, newPassword: 'reset-pass-3' } })).body.code).toBe('invalid_reset_link');
  });
});

describe('member_disabled', () => {
  it('signs a disabled member out everywhere; refresh and log-in say why', async () => {
    const o = await freshOrg(t);
    const second = await t.signIn(o.staff.username, 'password123');
    const off = await t.call('PATCH', `/members/${o.staff.id}`, { token: o.admin.token, org: o.orgId, body: { active: false } });
    expect([off.status, off.body.active]).toEqual([200, false]);
    expect((await me(o.staff.token)).status).toBe(401);
    for (const token of [o.staff.refreshToken, second.tokens.refreshToken]) {
      const res = await refresh(token);
      expect([res.status, res.body.code]).toEqual([403, 'member_disabled']);
    }
    const again = await login(o.staff.username, 'password123');
    expect([again.status, again.body.code]).toEqual([403, 'member_disabled']);
  });

  it('answers member_disabled on an organization whose access is off, while others still work', async () => {
    const a = await freshOrg(t);
    const b = await freshOrg(t);
    // b's guard also joins a, then a turns them off.
    await t.call('POST', '/members', { token: a.admin.token, org: a.orgId, body: { username: b.guard.username, role: 'staff' } });
    await t.call('PATCH', `/members/${b.guard.id}`, { token: a.admin.token, org: a.orgId, body: { active: false } });
    const signedIn = await login(b.guard.username, 'password123');
    expect(signedIn.status).toBe(200);
    const token = signedIn.body.tokens.accessToken;
    const blocked = await t.call('GET', '/settings', { token, org: a.orgId });
    expect([blocked.status, blocked.body.code]).toEqual([403, 'member_disabled']);
    expect((await t.call('GET', '/settings', { token, org: b.orgId })).status).toBe(200);
    expect((await t.call('GET', '/orgs/mine', { token })).body.map((x: { id: string }) => x.id)).toEqual([b.orgId]);
  });

  it('refuses the seeded member whose access is off', async () => {
    expect((await login('zoya.rehman', 'visitorpro')).body.code).toBe('member_disabled');
    // An account with no organization yet can still sign in (to create or join one).
    expect((await login('ali.raza', 'visitorpro')).status).toBe(200);
  });
});

describe('rate limits', () => {
  it('limits log-in tries per IP and username (429 with Retry-After)', async () => {
    const limited = await startApp({ RATE_LIMITS: 'on' });
    try {
      const username = uniqueName('rl');
      let last = 0;
      for (let i = 0; i < 21; i++) {
        last = (await limited.call('POST', '/auth/login', { body: { username, password: 'x' } })).status;
      }
      expect(last).toBe(429);
      const res = await limited.call('POST', '/auth/login', { body: { username, password: 'x' } });
      expect(res.body.code).toBe('rate_limited');
      expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
      // Another username from the same IP is not blocked by it.
      expect((await limited.call('POST', '/auth/login', { body: { username: uniqueName('rl'), password: 'x' } })).status).toBe(401);
    } finally {
      await limited.close();
    }
  });
});
