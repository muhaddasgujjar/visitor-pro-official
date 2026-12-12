import { Inject, Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';

import { ENV, type Env } from '../config/env';
import { deriveKey, hmacHex, randomToken, sha256Hex } from '../common/crypto';
import { AppError, err, isUniqueViolation } from '../common/errors';
import { parse, text } from '../common/http';
import { DbService } from '../db/db.service';
import { users } from '../db/schema';
import { toUser, userColumns, type User } from '../me/users';
import { GoogleVerifier } from './google';
import { Mailer } from './mailer';
import { resetEmail, resetLink } from './reset-email';
import { MAX_PASSWORD, MIN_PASSWORD, burnVerify, hashPassword, verifyPassword } from './passwords';
import { ACCESS_TOKEN_SECONDS, TokensService } from './tokens.service';

export const LOCKOUT_AFTER = 5;
export const LOCKOUT_MINUTES = 15;
export const RESET_TOKEN_MINUTES = 30;
export const RESET_WINDOW_MINUTES = 15;
export const RESET_REQUESTS_PER_WINDOW = 3;

export type AuthTokens = { accessToken: string; refreshToken: string; expiresIn: number };
export type AuthResponse = { user: User; tokens: AuthTokens };
/** created: the Google sign-in made a new account (the app goes on to onboarding). */
export type GoogleAuthResponse = AuthResponse & { created: boolean };

const email = z.string().trim().toLowerCase().max(254).regex(/^[^@\s]+@[^@\s]+\.[^@\s]+$/, 'Enter a valid email address');
const password = z.string().min(MIN_PASSWORD, `Use at least ${MIN_PASSWORD} characters`).max(MAX_PASSWORD);

const signupInput = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._]{3,30}$/, 'Username: 3 to 30 letters, digits, dots or underscores'),
  email,
  password,
  name: text(120).pipe(z.string().min(1, 'Name is required')),
  phone: text(40).optional(),
});
const loginInput = z.object({ username: z.string().trim().toLowerCase().max(100), password: z.string().max(MAX_PASSWORD) });
const refreshInput = z.object({ refreshToken: z.string().min(1).max(200) });
const changeInput = z.object({ currentPassword: z.string().max(MAX_PASSWORD), newPassword: password });
/** Either the account's email or its username (people sign in with the username). */
const forgotInput = z.union([
  z.object({ email }).strict(),
  z.object({ username: z.string().trim().toLowerCase().min(1).max(100) }).strict(),
]);
const resetInput = z.object({ token: z.string().min(1).max(200), newPassword: password });
const googleInput = z.object({ idToken: z.string().min(1).max(4096) });

@Injectable()
export class AuthService {
  private readonly emailKey: Buffer;
  private readonly publicApiUrl: string | undefined;

  constructor(
    @Inject(ENV) env: Env,
    @Inject(DbService) private readonly db: DbService,
    @Inject(TokensService) private readonly tokens: TokensService,
    @Inject(Mailer) private readonly mailer: Mailer,
    @Inject(GoogleVerifier) private readonly google: GoogleVerifier,
  ) {
    this.emailKey = deriveKey(env.MASTER_KEY, 'email-hash');
    this.publicApiUrl = env.PUBLIC_API_URL;
  }

  /** A new sign-in: a session (token family), its first refresh token, and an access token. */
  private async issue(userId: string, startSession: (refreshHash: string, expires: Date) => Promise<string>): Promise<AuthTokens> {
    const refresh = this.tokens.newRefreshToken();
    const sessionId = await startSession(refresh.hash, refresh.expiresAt);
    return { accessToken: await this.tokens.signAccess({ userId, sessionId }), refreshToken: refresh.token, expiresIn: ACCESS_TOKEN_SECONDS };
  }

  private startSessionOnPool = (userId: string) => async (hash: string, expires: Date) => {
    const { rows } = await this.db.pool.query<{ id: string }>('select account.start_session($1, $2, $3) as id', [userId, hash, expires]);
    return rows[0]!.id;
  };

  async signup(body: unknown): Promise<AuthResponse> {
    const input = parse(signupInput, body);
    const passwordHash = await hashPassword(input.password);
    try {
      return await this.db.withScope({}, async (tx) => {
        const [row] = await tx
          .insert(users)
          .values({ username: input.username, email: input.email, name: input.name, phone: input.phone || null, passwordHash })
          .returning(userColumns);
        const user = toUser(row!);
        const tokens = await this.issue(user.id, async (hash, expires) => {
          const { rows } = await tx.execute<{ id: string }>(sql`select account.start_session(${user.id}::uuid, ${hash}, ${expires}) as id`);
          return rows[0]!.id;
        });
        return { user, tokens };
      });
    } catch (e) {
      if (isUniqueViolation(e, 'users_username_key')) throw err.of(409, 'username_taken', 'That username is taken');
      if (isUniqueViolation(e, 'users_email_key')) throw err.of(409, 'email_taken', 'That email is already registered');
      throw e;
    }
  }

  async login(body: unknown): Promise<AuthResponse> {
    const input = parse(loginInput, body);
    const { rows } = await this.db.pool.query<{
      user_id: string;
      password_hash: string;
      locked_until: Date | null;
      has_memberships: boolean;
      any_active: boolean;
    }>('select * from account.login_lookup($1)', [input.username]);
    const found = rows[0];
    const wrong = () => err.of(401, 'unauthorized', 'Wrong username or password');
    if (!found) {
      await burnVerify(input.password);
      throw wrong();
    }
    if (found.locked_until && found.locked_until.getTime() > Date.now()) throw this.lockedOut();
    if (!(await verifyPassword(found.password_hash, input.password))) {
      // Kept even though the answer is an error: this runs outside any request transaction.
      const lock = await this.db.pool.query<{ until: Date | null }>('select account.login_failed($1, $2, $3::interval) as until', [
        found.user_id,
        LOCKOUT_AFTER,
        `${LOCKOUT_MINUTES} minutes`,
      ]);
      if (lock.rows[0]?.until) throw this.lockedOut();
      throw wrong();
    }
    if (found.has_memberships && !found.any_active) throw err.memberDisabled();
    await this.db.pool.query('select account.login_succeeded($1)', [found.user_id]);
    const tokens = await this.issue(found.user_id, this.startSessionOnPool(found.user_id));
    const user = await this.db.withScope({ userId: found.user_id }, async (tx) => {
      const [row] = await tx.select(userColumns).from(users).where(eq(users.id, found.user_id));
      return toUser(row!);
    });
    return { user, tokens };
  }

  /**
   * Sign in with Google. A Google account already linked signs in to its VisitorPro account. A new
   * one makes an account (a username from the email, no usable password until the user sets one
   * with "Forgot password"), unless an account already has that email: then 409 account_exists,
   * and the owner links Google from their profile after logging in, so nobody takes over an account
   * by its address.
   */
  async signInWithGoogle(body: unknown): Promise<GoogleAuthResponse> {
    const { idToken } = parse(googleInput, body);
    const g = await this.google.verify(idToken);
    const { rows } = await this.db.pool.query<{ user_id: string; has_memberships: boolean; any_active: boolean }>(
      'select * from account.identity_lookup($1, $2)',
      ['google', g.subject],
    );
    const found = rows[0];
    if (found) {
      if (found.has_memberships && !found.any_active) throw err.memberDisabled();
      const tokens = await this.issue(found.user_id, this.startSessionOnPool(found.user_id));
      const user = await this.db.withScope({ userId: found.user_id }, async (tx) => {
        const [row] = await tx.select(userColumns).from(users).where(eq(users.id, found.user_id));
        return toUser(row!);
      });
      return { user, tokens, created: false };
    }
    if (!g.emailVerified) throw err.of(400, 'google_email_unverified', 'Verify your Google email address first, then try again');
    const taken = await this.db.pool.query<{ taken: boolean }>('select account.email_in_use($1) as taken', [g.email]);
    if (taken.rows[0]?.taken) {
      throw err.of(409, 'account_exists', 'An account already uses this email. Log in with your username and password, then connect Google from your profile.');
    }
    const passwordHash = await hashPassword(randomToken('nopw_'));
    for (let attempt = 0; attempt < 6; attempt++) {
      const username = usernameFrom(g.email, attempt);
      try {
        return await this.db.withScope({}, async (tx) => {
          const [row] = await tx.insert(users).values({ username, email: g.email, name: g.name, phone: null, passwordHash }).returning(userColumns);
          const user = toUser(row!);
          await tx.execute(sql`select account.link_identity(${user.id}::uuid, 'google', ${g.subject}, ${g.email})`);
          const tokens = await this.issue(user.id, async (hash, expires) => {
            const { rows: s } = await tx.execute<{ id: string }>(sql`select account.start_session(${user.id}::uuid, ${hash}, ${expires}) as id`);
            return s[0]!.id;
          });
          return { user, tokens, created: true };
        });
      } catch (e) {
        if (isUniqueViolation(e, 'users_username_key')) continue;
        // Two taps at once: the other request made the account; this one signs in to it.
        if (isUniqueViolation(e, 'identities_pkey')) return this.signInWithGoogle(body);
        if (isUniqueViolation(e, 'users_email_key')) throw err.of(409, 'account_exists', 'An account already uses this email. Log in with your username and password, then connect Google from your profile.');
        throw e;
      }
    }
    throw new Error('Could not pick a free username');
  }

  /** Links a Google account to the signed-in user, so they can sign in with Google from then on. */
  async connectGoogle(body: unknown): Promise<void> {
    const { idToken } = parse(googleInput, body);
    const g = await this.google.verify(idToken);
    const { tx, userId } = this.db.ctx();
    const { rows } = await tx.execute<{ ok: boolean }>(sql`select account.link_identity(${userId}::uuid, 'google', ${g.subject}, ${g.email}) as ok`);
    if (!rows[0]?.ok) throw err.of(409, 'identity_taken', 'This Google account is connected to another VisitorPro account');
  }

  private lockedOut() {
    return err.of(423, 'locked_out', `Too many failed tries; try again in ${LOCKOUT_MINUTES} minutes or reset your password`);
  }

  async refresh(body: unknown): Promise<AuthTokens> {
    const input = parse(refreshInput, body);
    const next = this.tokens.newRefreshToken();
    const { rows } = await this.db.pool.query<{ outcome: string; user_id: string | null; session_id: string | null }>(
      'select * from account.rotate_refresh($1, $2, $3)',
      [sha256Hex(input.refreshToken), next.hash, next.expiresAt],
    );
    const r = rows[0];
    if (r?.outcome === 'member_disabled') throw err.memberDisabled();
    if (r?.outcome !== 'ok' || !r.user_id || !r.session_id) throw err.unauthorized('Refresh token is not valid');
    return {
      accessToken: await this.tokens.signAccess({ userId: r.user_id, sessionId: r.session_id }),
      refreshToken: next.token,
      expiresIn: ACCESS_TOKEN_SECONDS,
    };
  }

  /** Ends the caller's sign-in: its refresh tokens and access tokens stop working. */
  async logout(): Promise<void> {
    const { tx, sessionId } = this.db.ctx();
    await tx.execute(sql`select account.end_my_session(${sessionId}::uuid)`);
  }

  async changePassword(body: unknown): Promise<void> {
    const input = parse(changeInput, body);
    const { tx, userId, sessionId } = this.db.ctx();
    const { rows } = await tx.execute<{ hash: string }>(sql`select account.my_password_hash() as hash`);
    if (!rows[0]?.hash || !(await verifyPassword(rows[0].hash, input.currentPassword))) {
      throw err.of(400, 'wrong_password', 'Your current password is not right');
    }
    const hash = await hashPassword(input.newPassword);
    await tx.execute(sql`select account.set_my_password(${hash})`);
    // Other sign-ins of the account end; this one stays.
    await tx.execute(sql`select account.revoke_user_sessions(${userId}::uuid, 'password_change', ${sessionId}::uuid)`);
  }

  /** By email or username. Always 202 (no account discovery); 429 after three per email in 15 minutes. */
  async forgotPassword(body: unknown): Promise<void> {
    const parsed = parse(forgotInput, body);
    let address: string | null;
    if ('email' in parsed) address = parsed.email;
    else {
      const found = await this.db.pool.query<{ email: string | null }>('select account.email_for_username($1) as email', [parsed.username]);
      address = found.rows[0]?.email ?? null;
    }
    // No such username: the same 202 as an unknown email, so the form cannot be used to find accounts.
    if (!address) return;
    const input = { email: address };
    const token = randomToken('reset_');
    const { rows } = await this.db.pool.query<{ outcome: string }>(
      'select account.request_password_reset($1, $2, $3, $4, $5::interval, $6) as outcome',
      [
        input.email,
        hmacHex(this.emailKey, input.email),
        sha256Hex(token),
        new Date(Date.now() + RESET_TOKEN_MINUTES * 60_000),
        `${RESET_WINDOW_MINUTES} minutes`,
        RESET_REQUESTS_PER_WINDOW,
      ],
    );
    const outcome = rows[0]?.outcome;
    if (outcome === 'rate_limited') throw new AppError(429, 'rate_limited', 'Too many reset requests; try again later', { 'Retry-After': String(RESET_WINDOW_MINUTES * 60) });
    if (outcome === 'sent') {
      const mail = resetEmail(resetLink(this.publicApiUrl, token), RESET_TOKEN_MINUTES);
      await this.mailer.send(input.email, mail.subject, mail.text, mail.html);
    }
  }

  async resetPassword(body: unknown): Promise<void> {
    const input = parse(resetInput, body);
    const hash = await hashPassword(input.newPassword);
    const { rows } = await this.db.pool.query<{ ok: boolean }>('select account.reset_password($1, $2) as ok', [sha256Hex(input.token), hash]);
    if (!rows[0]?.ok) throw err.of(400, 'invalid_reset_link', 'This reset link has expired or was already used');
  }
}

/** A username from an email's local part (a.b@x → a.b), with digits added when it is taken. */
export function usernameFrom(email: string, attempt: number): string {
  let base = email.split('@')[0]!.toLowerCase().replace(/[^a-z0-9._]/g, '').replace(/^[._]+|[._]+$/g, '').slice(0, 24);
  if (base.length < 3) base = `user${base}`;
  if (attempt === 0) return base;
  return `${base}${attempt === 1 ? '' : '.'}${Math.floor(100 + Math.random() * 9900)}`.slice(0, 30);
}
