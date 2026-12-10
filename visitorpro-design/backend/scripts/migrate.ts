/**
 * Applies db/migrations as the owner role (DATABASE_OWNER_URL), then loads the organization-type
 * playbooks. They are reference data every database needs, production included (where the seed never
 * runs), so they belong to this step and not to the seed.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool, type Pool as PgPool } from 'pg';

/**
 * The playbooks of the organization types (PRD section 6), from db/playbooks.json: a copy of the app's
 * PLAYBOOKS (mobile src/features/playbooks/data.ts), which test/playbooks.spec.ts keeps equal. The
 * table is read-only for the API; an organization's own edits live in org_playbooks. Upserted on every
 * run, so a release that changes a default playbook updates it.
 */
export async function syncPlaybooks(pool: PgPool): Promise<number> {
  const playbooks = JSON.parse(readFileSync(resolve(__dirname, '../db/playbooks.json'), 'utf8')) as Record<string, { type: string; scenarios: unknown[] }>;
  const all = Object.values(playbooks);
  for (const { type, scenarios, ...rules } of all) {
    await pool.query(
      `insert into playbooks (type, scenarios, rules) values ($1, $2, $3)
       on conflict (type) do update set scenarios = excluded.scenarios, rules = excluded.rules, updated_at = now()
       where playbooks.scenarios is distinct from excluded.scenarios or playbooks.rules is distinct from excluded.rules`,
      [type, JSON.stringify(scenarios), JSON.stringify(rules)],
    );
  }
  return all.length;
}

export async function runMigrations(ownerUrl: string): Promise<void> {
  const pool = new Pool({ connectionString: ownerUrl, max: 1 });
  try {
    await migrate(drizzle(pool), { migrationsFolder: resolve(__dirname, '../db/migrations') });
    await syncPlaybooks(pool);
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  const url = process.env.DATABASE_OWNER_URL;
  if (!url) {
    console.error('Set DATABASE_OWNER_URL');
    process.exit(1);
  }
  runMigrations(url)
    .then(() => console.log('Migrations applied; playbooks loaded'))
    .catch((e: unknown) => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(1);
    });
}
