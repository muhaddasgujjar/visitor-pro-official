/**
 * Development seed: the organizations and accounts of the mobile mock (mobile/src/mocks/db.ts), so the
 * app can switch from the mock to this API by setting EXPO_PUBLIC_API_URL alone. Password for every
 * account: visitorpro. All people are fictional. Runs as the owner role; safe to run again.
 */
import { Pool } from 'pg';

import { hashPassword } from '../src/auth/passwords';

export const SEED_PASSWORD = 'visitorpro';

export const SEED = {
  orgs: {
    crescent: 'c1000000-0000-4000-8000-000000000001',
    lakeview: 'c1000000-0000-4000-8000-000000000002',
  },
  sites: {
    main: 'c2000000-0000-4000-8000-000000000001',
    gate2: 'c2000000-0000-4000-8000-000000000002',
    back: 'c2000000-0000-4000-8000-000000000003',
  },
  users: {
    sara: 'c3000000-0000-4000-8000-000000000001',
    hamza: 'c3000000-0000-4000-8000-000000000002',
    maryam: 'c3000000-0000-4000-8000-000000000003',
    imran: 'c3000000-0000-4000-8000-000000000004',
    kamran: 'c3000000-0000-4000-8000-000000000005',
    zoya: 'c3000000-0000-4000-8000-000000000006',
    ali: 'c3000000-0000-4000-8000-000000000007',
  },
} as const;

const PEOPLE: [keyof typeof SEED.users, string, string][] = [
  ['sara', 'sara.qureshi', 'Sara Qureshi'],
  ['hamza', 'hamza.ali', 'Hamza Ali'],
  ['maryam', 'maryam.noor', 'Maryam Noor'],
  ['imran', 'imran.shah', 'Imran Shah'],
  ['kamran', 'kamran.butt', 'Kamran Butt'],
  ['zoya', 'zoya.rehman', 'Zoya Rehman'],
  ['ali', 'ali.raza', 'Ali Raza'],
];

const { orgs, sites, users } = SEED;
// One person, several organizations, a different role in each (PRD section 2). Zoya's access is off;
// Ali has no organization.
const MEMBERSHIPS: [string, string, string, string | null, boolean][] = [
  [orgs.crescent, users.sara, 'admin', null, true],
  [orgs.crescent, users.hamza, 'staff', sites.main, true],
  [orgs.crescent, users.maryam, 'staff', sites.main, true],
  [orgs.crescent, users.imran, 'guard', sites.main, true],
  [orgs.crescent, users.kamran, 'guard', sites.gate2, true],
  [orgs.crescent, users.zoya, 'staff', sites.main, false],
  [orgs.lakeview, users.sara, 'staff', sites.back, true],
  [orgs.lakeview, users.imran, 'admin', null, true],
];

export async function seed(ownerUrl: string): Promise<void> {
  if (process.env.NODE_ENV === 'production') throw new Error('The development seed does not run in production');
  const pool = new Pool({ connectionString: ownerUrl, max: 1 });
  const client = await pool.connect();
  try {
    await client.query('begin');
    const hash = await hashPassword(SEED_PASSWORD);
    for (const [key, username, name] of PEOPLE) {
      await client.query(
        `insert into users (id, username, email, phone, name, password_hash) values ($1, $2, $3, $4, $5, $6)
         on conflict (id) do nothing`,
        [users[key], username, `${username.replace('.', '')}@example.com`, '+92 300 1234567', name, hash],
      );
    }
    await client.query(
      `insert into organizations (id, name, code, type, size, photo_policy, retention_days, capacity) values
         ($1, 'Crescent Tech Park', 'CTP-4821', 'office', '51-200', 'optional', 90, 40),
         ($2, 'Lakeview Hotel', 'LVH-1180', 'hotel', '11-50', 'required', 30, 40)
       on conflict (id) do nothing`,
      [orgs.crescent, orgs.lakeview],
    );
    await client.query(
      `insert into sites (id, org_id, name, created_at) values
         ($1, $4, 'Main Gate', now() - interval '3 seconds'),
         ($2, $4, 'Gate 2', now() - interval '2 seconds'),
         ($3, $5, 'Back Gate', now() - interval '1 second')
       on conflict (id) do nothing`,
      [sites.main, sites.gate2, sites.back, orgs.crescent, orgs.lakeview],
    );
    for (const [i, [orgId, userId, role, siteId, active]] of MEMBERSHIPS.entries()) {
      await client.query(
        `insert into memberships (org_id, user_id, role, site_id, active, created_at)
         values ($1, $2, $3, $4, $5, now() - make_interval(secs => $6)) on conflict do nothing`,
        [orgId, userId, role, siteId, active, 100 - i],
      );
    }
    await client.query(
      `insert into org_settings (org_id, require_id_scan, require_photo, host_approval, consent, overstay_alerts, watchlist_screening, end_of_day)
       values ($1, true, true, true, true, true, true, '20:00'), ($2, true, true, true, true, true, true, '20:00')
       on conflict do nothing`,
      [orgs.crescent, orgs.lakeview],
    );
    await client.query('commit');
  } catch (e) {
    await client.query('rollback');
    throw e;
  } finally {
    client.release();
    await pool.end();
  }
}

if (require.main === module) {
  const url = process.env.DATABASE_OWNER_URL;
  if (!url) {
    console.error('Set DATABASE_OWNER_URL');
    process.exit(1);
  }
  seed(url)
    .then(() => console.log(`Seeded: 2 organizations, ${PEOPLE.length} accounts (password: ${SEED_PASSWORD})`))
    .catch((e: unknown) => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(1);
    });
}
