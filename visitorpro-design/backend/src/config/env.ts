import { z } from 'zod';

/**
 * Environment, validated once at start-up. A missing or weak secret stops the process with a clear
 * message instead of running half-configured.
 */
const base64Key = z
  .string()
  .refine((v) => Buffer.from(v, 'base64').length === 32, 'must be 32 bytes, base64 (openssl rand -base64 32)');

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    /** The API's own connection: role vp_app (no superuser, no BYPASSRLS). */
    DATABASE_URL: z.string().url(),
    /** Migrations and seed: role vp_owner, which owns the tables. */
    DATABASE_OWNER_URL: z.string().url().optional(),
    /** The background worker (B7): role vp_worker. Only the worker process needs it. */
    DATABASE_WORKER_URL: z.string().url().optional(),
    REDIS_URL: z.string().url(),
    JWT_SECRET: z.string().min(32, 'must be at least 32 characters'),
    /** Wraps per-organization keys and encrypts stored idempotent answers. */
    MASTER_KEY: base64Key,
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
    /**
     * How email, SMS, WhatsApp and push leave: memory (kept for tests), console (printed to stdout,
     * local development only) or live (Resend, Twilio and Expo's push service; production).
     */
    MAIL_TRANSPORT: z.enum(['memory', 'console', 'live']).default('memory'),
    /** live transport: email through Resend. */
    RESEND_API_KEY: z.string().min(1).optional(),
    MAIL_FROM: z.string().min(3).optional(),
    /**
     * Who sends pass invites by WhatsApp and SMS: provider (the worker, through Twilio) or device (the
     * API answers with the message and the staff member's phone opens WhatsApp or the SMS app with it
     * filled in; no provider account needed). Email always goes through the transport.
     */
    PHONE_MESSAGES: z.enum(['provider', 'device']).default('provider'),
    /**
     * The API's address as the visitor's phone reaches it, e.g. https://api.example.com/v1. When set,
     * WhatsApp and SMS pass messages carry a link to the pass card page with the QR code (pass-card.ts).
     */
    PUBLIC_API_URL: z.string().url().optional(),
    /** The web console's address, e.g. https://console.example.com. The reset page links to its browser reset form. */
    PUBLIC_WEB_URL: z.string().url().optional(),
    /** live transport: SMS and WhatsApp through Twilio. */
    TWILIO_ACCOUNT_SID: z.string().min(1).optional(),
    TWILIO_AUTH_TOKEN: z.string().min(1).optional(),
    TWILIO_SMS_FROM: z.string().min(1).optional(),
    TWILIO_WHATSAPP_FROM: z.string().min(1).optional(),
    /** live transport: Expo push. Optional (needed only when the Expo project enforces push security). */
    EXPO_ACCESS_TOKEN: z.string().min(1).optional(),
    /** Behind a proxy, the number of hops to trust for the client IP (rate limits). */
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    /** Rate limits (per IP on the auth routes, per account on ID reveals and code lookups). Only the test suite turns them off (and tests them on their own). */
    RATE_LIMITS: z.enum(['on', 'off']).default('on'),
    /** Private bucket for ID images and photos (B2). The API itself talks to S3_ENDPOINT. */
    S3_ENDPOINT: z.string().url(),
    /**
     * The address phones use for signed upload and view URLs, when it differs from S3_ENDPOINT (in
     * Docker the API reaches http://s3:8333, a phone needs http://<LAN IP>:8333). The URL is signed
     * for this host, so it must be the one the phone calls.
     */
    S3_PUBLIC_ENDPOINT: z.string().url().optional(),
    S3_BUCKET: z.string().min(3),
    S3_REGION: z.string().default('us-east-1'),
    S3_ACCESS_KEY: z.string().min(1),
    S3_SECRET_KEY: z.string().min(1),
    /**
     * Browser origins allowed to call the API (CORS), comma-separated and exact, e.g.
     * http://localhost:8082 for the app's web preview. Unset (the default): no CORS headers, so no
     * browser page can call the API; the phone app does not need them. "*" is refused.
     */
    CORS_ORIGINS: z
      .string()
      .optional()
      .transform((v) => (v ?? '').split(',').map((o) => o.trim()).filter(Boolean))
      .pipe(z.array(z.string().refine((o) => URL.canParse(o) && new URL(o).origin === o, 'each origin is scheme://host[:port] with no path'))),
    /**
     * Google sign-in: the OAuth client IDs whose ID tokens the API accepts (the web, iOS and Android
     * clients of one Google Cloud project), comma-separated. Unset: POST /auth/google answers 503.
     */
    GOOGLE_CLIENT_IDS: z
      .string()
      .optional()
      .transform((v) => (v ?? '').split(',').map((o) => o.trim()).filter(Boolean)),
    /** "Today" for summaries and duplicate checks (organizations have no time zone of their own yet). */
    APP_TIMEZONE: z.string().default('Asia/Karachi'),
  })
  .superRefine((env, ctx) => {
    try {
      new Intl.DateTimeFormat('en', { timeZone: env.APP_TIMEZONE });
    } catch {
      ctx.addIssue({ code: 'custom', path: ['APP_TIMEZONE'], message: 'is not a known time zone' });
    }
    if (env.NODE_ENV === 'production' && env.RATE_LIMITS === 'off') {
      ctx.addIssue({ code: 'custom', path: ['RATE_LIMITS'], message: 'rate limits cannot be off in production' });
    }
    if (env.NODE_ENV === 'production' && env.MAIL_TRANSPORT === 'console') {
      ctx.addIssue({ code: 'custom', path: ['MAIL_TRANSPORT'], message: 'console mail prints reset links; not allowed in production' });
    }
    if (env.NODE_ENV === 'production' && env.MAIL_TRANSPORT === 'memory') {
      ctx.addIssue({ code: 'custom', path: ['MAIL_TRANSPORT'], message: 'memory keeps messages in the process; production needs live' });
    }
    // Production needs every provider. In development a channel without its settings is printed
    // instead (see transportFor), so email can go live before the Twilio account is ready.
    if (env.MAIL_TRANSPORT === 'live' && env.NODE_ENV === 'production') {
      const twilio = env.PHONE_MESSAGES === 'provider' ? (['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_SMS_FROM', 'TWILIO_WHATSAPP_FROM'] as const) : [];
      for (const k of ['RESEND_API_KEY', 'MAIL_FROM', ...twilio] as const) {
        if (!env[k]) ctx.addIssue({ code: 'custom', path: [k], message: 'is required when MAIL_TRANSPORT is live in production' });
      }
    }
    // A half-set provider is a typo, not a choice: refuse it everywhere.
    const resend = [env.RESEND_API_KEY, env.MAIL_FROM].filter(Boolean).length;
    if (resend === 1) ctx.addIssue({ code: 'custom', path: [env.RESEND_API_KEY ? 'MAIL_FROM' : 'RESEND_API_KEY'], message: 'RESEND_API_KEY and MAIL_FROM go together' });
    const twilioAuth = [env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN].filter(Boolean).length;
    if (twilioAuth === 1) ctx.addIssue({ code: 'custom', path: [env.TWILIO_ACCOUNT_SID ? 'TWILIO_AUTH_TOKEN' : 'TWILIO_ACCOUNT_SID'], message: 'TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN go together' });
    if (twilioAuth === 0 && (env.TWILIO_SMS_FROM || env.TWILIO_WHATSAPP_FROM)) {
      ctx.addIssue({ code: 'custom', path: ['TWILIO_ACCOUNT_SID'], message: 'a Twilio sender needs TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN' });
    }
  });

export type Env = z.infer<typeof schema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  // Docker Compose passes an unset ${VAR:-} as an empty string: treat it as not set.
  const parsed = schema.safeParse(Object.fromEntries(Object.entries(source).filter(([, v]) => v !== '')));
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid environment:\n${lines.join('\n')}`);
  }
  return parsed.data;
}

export const ENV = Symbol('ENV');
