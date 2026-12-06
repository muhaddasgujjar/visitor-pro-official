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
    REDIS_URL: z.string().url(),
    JWT_SECRET: z.string().min(32, 'must be at least 32 characters'),
    /** Wraps per-organization keys and encrypts stored idempotent answers. */
    MASTER_KEY: base64Key,
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
    /** memory: kept for tests; console: printed to stdout for local development only. */
    MAIL_TRANSPORT: z.enum(['memory', 'console']).default('memory'),
    /** Behind a proxy, the number of hops to trust for the client IP (rate limits). */
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    /** Per-IP limits on the auth routes. Only the test suite turns them off (and tests them on their own). */
    RATE_LIMITS: z.enum(['on', 'off']).default('on'),
    S3_ENDPOINT: z.string().url().optional(),
    S3_BUCKET: z.string().optional(),
    S3_ACCESS_KEY: z.string().optional(),
    S3_SECRET_KEY: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production' && env.RATE_LIMITS === 'off') {
      ctx.addIssue({ code: 'custom', path: ['RATE_LIMITS'], message: 'rate limits cannot be off in production' });
    }
    if (env.NODE_ENV === 'production' && env.MAIL_TRANSPORT === 'console') {
      ctx.addIssue({ code: 'custom', path: ['MAIL_TRANSPORT'], message: 'console mail prints reset links; not allowed in production' });
    }
  });

export type Env = z.infer<typeof schema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid environment:\n${lines.join('\n')}`);
  }
  return parsed.data;
}

export const ENV = Symbol('ENV');
