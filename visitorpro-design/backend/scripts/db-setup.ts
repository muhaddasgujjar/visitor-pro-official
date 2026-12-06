/**
 * Creates the two database roles and the database, as a superuser (DATABASE_ADMIN_URL):
 * - vp_owner: owns the tables; used by migrations and the seed only.
 * - vp_app: the API's role. Not a superuser, no BYPASSRLS, no CREATEDB/CREATEROLE.
 * Role passwords come from DATABASE_OWNER_URL and DATABASE_URL. Safe to run again.
 * --drop drops the database first (never in production).
 */
import { Client } from 'pg';

const ident = (s: string) => `"${s.replace(/"/g, '""')}"`;
const literal = (s: string) => `'${s.replace(/'/g, "''")}'`;

async function ensureRole(client: Client, name: string, password: string, extra: string) {
  const { rowCount } = await client.query('select 1 from pg_roles where rolname = $1', [name]);
  const verb = rowCount ? 'alter' : 'create';
  await client.query(`${verb} role ${ident(name)} with login password ${literal(password)} ${extra}`);
}

export async function setupDatabase(urls: { admin: string; app: string; owner: string }, drop: boolean): Promise<void> {
  const app = new URL(urls.app);
  const owner = new URL(urls.owner);
  const database = app.pathname.slice(1);
  if (drop && process.env.NODE_ENV === 'production') throw new Error('--drop is not allowed in production');
  const client = new Client({ connectionString: urls.admin });
  await client.connect();
  try {
    await ensureRole(client, decodeURIComponent(owner.username), decodeURIComponent(owner.password), 'nosuperuser nocreaterole nocreatedb nobypassrls');
    await ensureRole(client, decodeURIComponent(app.username), decodeURIComponent(app.password), 'nosuperuser nocreaterole nocreatedb nobypassrls noinherit');
    if (drop) {
      await client.query('select pg_terminate_backend(pid) from pg_stat_activity where datname = $1 and pid <> pg_backend_pid()', [database]);
      await client.query(`drop database if exists ${ident(database)}`);
    }
    const { rowCount } = await client.query('select 1 from pg_database where datname = $1', [database]);
    if (!rowCount) await client.query(`create database ${ident(database)} owner ${ident(decodeURIComponent(owner.username))}`);
    await client.query(`revoke all on database ${ident(database)} from public`);
    await client.query(`grant connect on database ${ident(database)} to ${ident(decodeURIComponent(app.username))}`);
  } finally {
    await client.end();
  }
}

if (require.main === module) {
  const admin = process.env.DATABASE_ADMIN_URL;
  const app = process.env.DATABASE_URL;
  const owner = process.env.DATABASE_OWNER_URL;
  if (!admin || !app || !owner) {
    console.error('Set DATABASE_ADMIN_URL, DATABASE_URL and DATABASE_OWNER_URL');
    process.exit(1);
  }
  setupDatabase({ admin, app, owner }, process.argv.includes('--drop'))
    .then(() => console.log(`Database ${new URL(app).pathname.slice(1)} ready`))
    .catch((e: unknown) => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(1);
    });
}
