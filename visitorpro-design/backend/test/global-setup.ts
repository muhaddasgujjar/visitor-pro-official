import Redis from 'ioredis';

import { setupDatabase } from '../scripts/db-setup';
import { runMigrations } from '../scripts/migrate';
import { seed } from '../scripts/seed';
import './env';

/** A fresh test database for every run: roles, migrations, the seed; and an empty Redis database. */
export default async function globalSetup() {
  const env = process.env as Record<string, string>;
  await setupDatabase({ admin: env.DATABASE_ADMIN_URL!, app: env.DATABASE_URL!, owner: env.DATABASE_OWNER_URL!, worker: env.DATABASE_WORKER_URL! }, true);
  await runMigrations(env.DATABASE_OWNER_URL!);
  await seed(env.DATABASE_OWNER_URL!);
  const redis = new Redis(env.REDIS_URL!);
  await redis.flushdb();
  redis.disconnect();
}
