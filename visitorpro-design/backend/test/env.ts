/** Test environment: a separate database (visitorpro_test), Redis database 15 and bucket. CI sets the same. */
const defaults: Record<string, string> = {
  NODE_ENV: 'test',
  DATABASE_ADMIN_URL: 'postgres://postgres:postgres@localhost:5432/postgres',
  DATABASE_OWNER_URL: 'postgres://vp_owner:vp_owner_dev@localhost:5432/visitorpro_test',
  DATABASE_URL: 'postgres://vp_app:vp_app_dev@localhost:5432/visitorpro_test',
  DATABASE_WORKER_URL: 'postgres://vp_worker:vp_worker_dev@localhost:5432/visitorpro_test',
  REDIS_URL: 'redis://localhost:6379/15',
  JWT_SECRET: 'test-jwt-secret-0123456789abcdef0123456789',
  MASTER_KEY: Buffer.alloc(32, 7).toString('base64'),
  MAIL_TRANSPORT: 'memory',
  LOG_LEVEL: 'silent',
  RATE_LIMITS: 'off',
  // Google sign-in: tests sign their own ID tokens (helpers.googleToken) for this client.
  GOOGLE_CLIENT_IDS: 'test-client.apps.googleusercontent.com',
  // SeaweedFS from docker compose (CI starts the same); tests use their own bucket.
  S3_ENDPOINT: 'http://localhost:8333',
  S3_BUCKET: 'visitorpro-test',
  S3_ACCESS_KEY: 'visitorpro',
  S3_SECRET_KEY: 'visitorpro-dev-secret',
};
for (const [k, v] of Object.entries(defaults)) process.env[k] ??= v;
