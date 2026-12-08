import { decrypt, deriveKey, encrypt } from '../src/common/crypto';
import { clampLimit } from '../src/common/http';
import { scrub } from '../src/common/logger';
import { loadEnv } from '../src/config/env';

describe('scrub (logs never hold personal data)', () => {
  it.each([
    ['login failed for saraqureshi@example.com', 'login failed for [email]'],
    ['CNIC 35202-1234567-1 on file', 'CNIC [id] on file'],
    ['call +92 300 1234567 now', 'call [phone] now'],
    ['link visitorpro://reset-password?token=reset_abcdefghijklmnopqrstu', 'link visitorpro://reset-password?token=[redacted]'],
    ['refresh rt_AbCdEfGhIjKlMnOpQrStUv given', 'refresh [token] given'],
    ['Bearer eyJhbGciOi.eyJzdWIiOi.c2lnbmF0dXJl', 'Bearer [jwt]'],
  ])('%s', (input, out) => expect(scrub(input)).toBe(out));
});

describe('encryption', () => {
  const key = deriveKey(Buffer.alloc(32, 1).toString('base64'), 'test');
  it('round-trips and binds the additional data', () => {
    const blob = encrypt(key, Buffer.from('35202-1234567-1'), 'org-a');
    expect(blob.toString('latin1')).not.toContain('35202');
    expect(decrypt(key, blob, 'org-a').toString()).toBe('35202-1234567-1');
    expect(() => decrypt(key, blob, 'org-b')).toThrow();
  });
  it('derives different keys per purpose', () => {
    expect(deriveKey(Buffer.alloc(32, 1).toString('base64'), 'a').equals(deriveKey(Buffer.alloc(32, 1).toString('base64'), 'b'))).toBe(false);
  });
});

describe('environment', () => {
  const ok = {
    DATABASE_URL: 'postgres://vp_app:x@localhost/db',
    REDIS_URL: 'redis://localhost:6379',
    JWT_SECRET: 'x'.repeat(32),
    MASTER_KEY: Buffer.alloc(32).toString('base64'),
    S3_ENDPOINT: 'http://localhost:8333',
    S3_BUCKET: 'visitorpro',
    S3_ACCESS_KEY: 'key',
    S3_SECRET_KEY: 'secret',
  };
  it('accepts a complete environment', () => expect(loadEnv(ok).PORT).toBe(3000));
  it('refuses a short secret or a wrong-sized master key', () => {
    expect(() => loadEnv({ ...ok, JWT_SECRET: 'short' })).toThrow(/JWT_SECRET/);
    expect(() => loadEnv({ ...ok, MASTER_KEY: Buffer.alloc(16).toString('base64') })).toThrow(/MASTER_KEY/);
  });
  it('refuses an unknown time zone and missing storage settings', () => {
    expect(() => loadEnv({ ...ok, APP_TIMEZONE: 'Mars/Olympus' })).toThrow(/APP_TIMEZONE/);
    expect(() => loadEnv({ ...ok, S3_BUCKET: undefined })).toThrow(/S3_BUCKET/);
  });
  it('refuses unsafe settings in production', () => {
    expect(() => loadEnv({ ...ok, NODE_ENV: 'production', MAIL_TRANSPORT: 'console' })).toThrow(/MAIL_TRANSPORT/);
    expect(() => loadEnv({ ...ok, NODE_ENV: 'production', RATE_LIMITS: 'off' })).toThrow(/RATE_LIMITS/);
  });
  it('reads CORS origins as an exact list, none by default, and refuses "*" or a path', () => {
    expect(loadEnv(ok).CORS_ORIGINS).toEqual([]);
    expect(loadEnv({ ...ok, CORS_ORIGINS: 'http://localhost:8082, https://admin.example.com' }).CORS_ORIGINS).toEqual(['http://localhost:8082', 'https://admin.example.com']);
    expect(() => loadEnv({ ...ok, CORS_ORIGINS: '*' })).toThrow(/CORS_ORIGINS/);
    expect(() => loadEnv({ ...ok, CORS_ORIGINS: 'http://localhost:8082/app' })).toThrow(/CORS_ORIGINS/);
  });
});

describe('page limit', () => {
  it('is held to 1..100 like the mock, 20 when missing or unreadable', () => {
    expect([clampLimit(undefined), clampLimit('abc'), clampLimit('0'), clampLimit('-5'), clampLimit('200'), clampLimit('35')]).toEqual([20, 20, 20, 1, 100, 35]);
  });
});
