import { decrypt, deriveKey, encrypt } from '../src/common/crypto';
import { clampLimit } from '../src/common/http';
import { scrub } from '../src/common/logger';
import { loadEnv } from '../src/config/env';
import { ConsoleTransport, LiveTransport, MixedTransport, transportFor } from '../src/delivery/transport';
import { resetLandingHtml } from '../src/auth/reset-email';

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
    expect(() => loadEnv({ ...ok, NODE_ENV: 'production', MAIL_TRANSPORT: 'memory' })).toThrow(/MAIL_TRANSPORT/);
  });

  it('needs every provider setting for the live transport', () => {
    expect(() => loadEnv({ ...ok, NODE_ENV: 'production', MAIL_TRANSPORT: 'live' })).toThrow(/RESEND_API_KEY[\s\S]*TWILIO_WHATSAPP_FROM/);
    // Development may go live one provider at a time, but never with a half-set provider.
    expect(loadEnv({ ...ok, MAIL_TRANSPORT: 'live', RESEND_API_KEY: 're_x', MAIL_FROM: 'a <a@example.com>' }).MAIL_TRANSPORT).toBe('live');
    expect(() => loadEnv({ ...ok, MAIL_TRANSPORT: 'live', RESEND_API_KEY: 're_x' })).toThrow(/MAIL_FROM/);
    expect(() => loadEnv({ ...ok, TWILIO_ACCOUNT_SID: 'AC1' })).toThrow(/TWILIO_AUTH_TOKEN/);
    expect(() => loadEnv({ ...ok, TWILIO_SMS_FROM: '+1555' })).toThrow(/TWILIO_ACCOUNT_SID/);
    const live = {
      ...ok, MAIL_TRANSPORT: 'live', RESEND_API_KEY: 're_x', MAIL_FROM: 'VisitorPro <no-reply@example.com>',
      TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 'tok', TWILIO_SMS_FROM: '+15550000000', TWILIO_WHATSAPP_FROM: '+15550000001',
    };
    expect(loadEnv(live).MAIL_TRANSPORT).toBe('live');
    expect(loadEnv({ ...live, NODE_ENV: 'production' }).NODE_ENV).toBe('production');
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

describe('transportFor (which channels go live)', () => {
  const base = {
    DATABASE_URL: 'postgres://vp_app:x@localhost/db', REDIS_URL: 'redis://localhost:6379', JWT_SECRET: 'x'.repeat(32),
    MASTER_KEY: Buffer.alloc(32).toString('base64'), S3_ENDPOINT: 'http://localhost:8333', S3_BUCKET: 'visitorpro', S3_ACCESS_KEY: 'k', S3_SECRET_KEY: 's',
    MAIL_TRANSPORT: 'live',
  };
  const twilio = { TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 'tok', TWILIO_SMS_FROM: '+15550000000', TWILIO_WHATSAPP_FROM: '+15550000001' };
  const resend = { RESEND_API_KEY: 're_x', MAIL_FROM: 'VisitorPro <no-reply@example.com>' };

  it('is fully live when every provider is set', () => {
    expect(transportFor(loadEnv({ ...base, ...resend, ...twilio }))).toBeInstanceOf(LiveTransport);
  });

  it('in development, prints the channels whose provider is missing', async () => {
    const t = transportFor(loadEnv({ ...base, ...resend }));
    expect(t).toBeInstanceOf(MixedTransport);
    const write = jest.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const sms = jest.spyOn(ConsoleTransport.prototype, 'sms');
    try {
      expect(await t.sms('+923001234567', 'Hi')).toEqual({ ok: true });
      expect(sms).toHaveBeenCalled();
    } finally {
      write.mockRestore();
      sms.mockRestore();
    }
  });
});

describe('live transport (providers over HTTPS)', () => {
  const env = loadEnv({
    DATABASE_URL: 'postgres://vp_app:x@localhost/db', REDIS_URL: 'redis://localhost:6379', JWT_SECRET: 'x'.repeat(32),
    MASTER_KEY: Buffer.alloc(32).toString('base64'), S3_ENDPOINT: 'http://localhost:8333', S3_BUCKET: 'visitorpro', S3_ACCESS_KEY: 'k', S3_SECRET_KEY: 's',
    MAIL_TRANSPORT: 'live', RESEND_API_KEY: 're_test', MAIL_FROM: 'VisitorPro <no-reply@example.com>',
    TWILIO_ACCOUNT_SID: 'AC123', TWILIO_AUTH_TOKEN: 'tok', TWILIO_SMS_FROM: '+15550000000', TWILIO_WHATSAPP_FROM: '+15550000001',
  });
  const calls: { url: string; init: RequestInit }[] = [];
  const answer = (status: number, json: unknown = {}) =>
    (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      return new Response(JSON.stringify(json), { status });
    }) as typeof fetch;

  it('sends SMS and WhatsApp through Twilio; 4xx is permanent, 5xx and 429 are retried', async () => {
    calls.length = 0;
    expect(await new LiveTransport(env, answer(201)).sms('+92 300 1234567', 'Hi')).toEqual({ ok: true });
    const { url, init } = calls[0]!;
    expect(url).toBe('https://api.twilio.com/2010-04-01/Accounts/AC123/Messages.json');
    expect(String(init.body)).toBe('From=%2B15550000000&To=%2B923001234567&Body=Hi');
    expect((init.headers as Record<string, string>).Authorization).toBe(`Basic ${Buffer.from('AC123:tok').toString('base64')}`);
    await new LiveTransport(env, answer(201)).whatsapp('+923001234567', 'Hi');
    expect(String(calls[1]!.init.body)).toContain('From=whatsapp%3A%2B15550000001&To=whatsapp%3A%2B923001234567');
    expect(await new LiveTransport(env, answer(400)).sms('+1', 'x')).toMatchObject({ ok: false, permanent: true });
    expect(await new LiveTransport(env, answer(503)).sms('+1', 'x')).toMatchObject({ ok: false, permanent: false });
    expect(await new LiveTransport(env, answer(429)).sms('+1', 'x')).toMatchObject({ ok: false, permanent: false });
    const down = (async () => { throw new Error('ECONNRESET'); }) as typeof fetch;
    expect(await new LiveTransport(env, down).email('a@example.com', 's', 't')).toMatchObject({ ok: false, permanent: false });
  });

  it('sends email through Resend', async () => {
    calls.length = 0;
    expect(await new LiveTransport(env, answer(200, { id: 'x' })).email('a@example.com', 'Subject', 'Text')).toEqual({ ok: true });
    expect(calls[0]!.url).toBe('https://api.resend.com/emails');
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ from: 'VisitorPro <no-reply@example.com>', to: ['a@example.com'], subject: 'Subject', text: 'Text' });
  });

  it('sends HTML with inline images and an idempotency key through Resend', async () => {
    calls.length = 0;
    const inline = [{ filename: 'pass-qr.png', content: 'iVBOR', contentType: 'image/png', contentId: 'pass-qr' }];
    await new LiveTransport(env, answer(200, { id: 'x' })).email('a@example.com', 'S', 'T', { html: '<p>H</p>', inline, idempotencyKey: 'outbox/1' });
    expect((calls[0]!.init.headers as Record<string, string>)['Idempotency-Key']).toBe('outbox/1');
    expect(JSON.parse(String(calls[0]!.init.body))).toMatchObject({
      text: 'T', html: '<p>H</p>', attachments: [{ filename: 'pass-qr.png', content: 'iVBOR', content_type: 'image/png', content_id: 'pass-qr' }],
    });
  });

  it('pushes through Expo and reports tokens that are no longer registered', async () => {
    calls.length = 0;
    const tickets = { data: [{ status: 'ok' }, { status: 'error', details: { error: 'DeviceNotRegistered' } }] };
    const data = { url: '/home', orgId: 'o' };
    const res = await new LiveTransport(env, answer(200, tickets)).push([
      { token: 'ExponentPushToken[a]', title: 't', body: 'b', data },
      { token: 'ExponentPushToken[b]', title: 't', body: 'b', data },
    ]);
    expect(res).toEqual([
      { token: 'ExponentPushToken[a]', ok: true, unregistered: false },
      { token: 'ExponentPushToken[b]', ok: false, unregistered: true },
    ]);
    await expect(new LiveTransport(env, answer(500)).push([{ token: 'x', title: 't', body: 'b', data }])).rejects.toThrow(/500/);
  });
});

describe('reset landing page', () => {
  const token = `reset_${'a'.repeat(20)}`;
  it('offers the browser reset form when the console address is known, and tries the app only on a phone', () => {
    const html = resetLandingHtml(token, 'https://console.example.com/');
    expect(html).toContain(`https://console.example.com/reset-password?token=${token}`);
    expect(html).toContain('Reset in this browser');
    expect(html).toContain(`visitorpro://reset-password?token=${token}`);
    expect(html).toMatch(/Android\|iPhone/);
  });
  it('without a console address it only opens the app', () => {
    expect(resetLandingHtml(token)).not.toContain('Reset in this browser');
  });
});
