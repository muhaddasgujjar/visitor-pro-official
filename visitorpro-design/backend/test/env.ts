/** Test environment: a separate database (visitorpro_test) and Redis database 15. CI sets the same. */
const defaults: Record<string, string> = {
  NODE_ENV: 'test',
  DATABASE_ADMIN_URL: 'postgres://postgres:postgres@localhost:5432/postgres',
  DATABASE_OWNER_URL: 'postgres://vp_owner:vp_owner_dev@localhost:5432/visitorpro_test',
  DATABASE_URL: 'postgres://vp_app:vp_app_dev@localhost:5432/visitorpro_test',
  REDIS_URL: 'redis://localhost:6379/15',
  JWT_SECRET: 'test-jwt-secret-0123456789abcdef0123456789',
  MASTER_KEY: Buffer.alloc(32, 7).toString('base64'),
  MAIL_TRANSPORT: 'memory',
  LOG_LEVEL: 'silent',
  RATE_LIMITS: 'off',
};
for (const [k, v] of Object.entries(defaults)) process.env[k] ??= v;
