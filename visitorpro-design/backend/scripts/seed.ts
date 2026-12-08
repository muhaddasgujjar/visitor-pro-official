/**
 * Development seed: the organizations and accounts of the mobile mock (mobile/src/mocks/db.ts), so the
 * app can switch from the mock to this API by setting EXPO_PUBLIC_API_URL alone. Password for every
 * account: visitorpro. All people are fictional. Runs as the owner role; safe to run again.
 */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolClient } from 'pg';

import { hashPassword } from '../src/auth/passwords';
import { sha256Hex } from '../src/common/crypto';
import { OrgKeys, type Executor } from '../src/keys/org-keys';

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
  /** Visits of Crescent Tech Park, as in the mock (B2). */
  visits: {
    rina: 'c4000000-0000-4000-8000-000000000001',
    bilal: 'c4000000-0000-4000-8000-000000000002',
    sana: 'c4000000-0000-4000-8000-000000000003',
    usman: 'c4000000-0000-4000-8000-000000000004',
    hira: 'c4000000-0000-4000-8000-000000000005',
  },
  /** Pending visitor requests of Crescent Tech Park, as in the mock (B4). */
  requests: {
    farhan: 'c5000000-0000-4000-8000-000000000001',
    nadia: 'c5000000-0000-4000-8000-000000000002',
    tariq: 'c5000000-0000-4000-8000-000000000003',
  },
  /** Equipment passes of Crescent Tech Park, as in the mock (B5). EQ-1042 is still out with Usman's visit. */
  equipment: {
    eq1042: 'c6000000-0000-4000-8000-000000000001',
    eq1039: 'c6000000-0000-4000-8000-000000000002',
    eq1040: 'c6000000-0000-4000-8000-000000000003',
  },
} as const;

/** ID numbers of the sample visitors and watchlist (fictional), so tests can match them. */
export const SEED_IDS = {
  rina: '35202-1234482-1',
  bilal: '42101-7654321-3',
  sana: '61101-2345678-5',
  usman: '35201-8765432-7',
  hira: '37405-1122334-9',
  watchlisted: '35202-9988552-1',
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
    const masterKey = process.env.MASTER_KEY;
    if (!masterKey) throw new Error('Set MASTER_KEY: the seed encrypts sample ID numbers with the API\'s keys');
    const keys = new OrgKeys(masterKey);
    await seedVisits(client, keys);
    await seedPassCodes(client, keys);
    await seedRequestsAndAlerts(client);
    await seedEquipment(client, keys);
    await seedPlaybooks(client);
    await client.query('commit');
  } catch (e) {
    await client.query('rollback');
    throw e;
  } finally {
    client.release();
    await pool.end();
  }
}

type SampleVisit = {
  key: keyof typeof SEED.visits;
  name: string;
  company: string;
  purpose: string;
  status: 'on_site' | 'expected' | 'left';
  /** Hours from now. */
  inAt: number | null;
  outAt: number | null;
  expectedAt: number | null;
  passNumber: string;
  passFrom: number;
  passTo: number;
  phone: string;
  host: keyof typeof SEED.users;
};

// Times are relative to the seed run: Bilal's pass ended an hour ago (overstay), Sana is expected.
const SAMPLE_VISITS: SampleVisit[] = [
  { key: 'rina', name: 'Rina Sari', company: 'Maju Jaya Ltd', purpose: 'Business meeting', status: 'on_site', inAt: -2, outAt: null, expectedAt: -2.5, passNumber: 'VP-0471', passFrom: -2, passTo: 8, phone: '+92 300 1110001', host: 'hamza' },
  { key: 'bilal', name: 'Bilal Ahmed', company: 'Nova Logistics', purpose: 'Delivery', status: 'on_site', inAt: -11, outAt: null, expectedAt: -11.5, passNumber: 'VP-0468', passFrom: -11, passTo: -1, phone: '+92 300 1110002', host: 'maryam' },
  { key: 'sana', name: 'Sana Malik', company: 'Orbit Interiors', purpose: 'Interview', status: 'expected', inAt: null, outAt: null, expectedAt: 1, passNumber: 'VP-0472', passFrom: -3, passTo: 8, phone: '+92 300 1110003', host: 'hamza' },
  { key: 'usman', name: 'Usman Tariq', company: 'Blue Ridge Supply', purpose: 'Maintenance', status: 'on_site', inAt: -3, outAt: null, expectedAt: -3.5, passNumber: 'VP-0469', passFrom: -3, passTo: 7, phone: '+92 300 1110004', host: 'hamza' },
  { key: 'hira', name: 'Hira Farooq', company: 'Crescent Foods', purpose: 'Meeting', status: 'left', inAt: -4, outAt: -1, expectedAt: -4.5, passNumber: 'VP-0466', passFrom: -4, passTo: 6, phone: '+92 300 1110005', host: 'hamza' },
];

const HISTORY: [string, string][] = [
  ['Adeel Shah', 'Metro Prints'], ['Bushra Khan', 'Sky Telecom'], ['Danish Ali', 'Nova Logistics'], ['Erum Javed', 'Zenith Audit'],
  ['Faisal Noor', 'Apex Couriers'], ['Ghazala Pervez', 'Pine Labs'], ['Haris Butt', 'Blue Ridge Supply'], ['Iqra Saleem', 'Orbit Interiors'],
  ['Junaid Akhtar', 'Crescent Foods'], ['Kiran Abbas', 'Maju Jaya Ltd'], ['Laiba Riaz', 'Metro Prints'], ['Mohsin Raza', 'Sky Telecom'],
  ['Nimra Aslam', 'Nova Logistics'], ['Omer Farooq', 'Zenith Audit'], ['Parveen Akram', 'Apex Couriers'], ['Qasim Ali', 'Pine Labs'],
  ['Rabia Anwar', 'Blue Ridge Supply'], ['Saad Hassan', 'Orbit Interiors'], ['Tahira Bibi', 'Crescent Foods'], ['Umair Khalid', 'Maju Jaya Ltd'],
  ['Waqas Ahmed', 'Metro Prints'], ['Yasmin Shah', 'Sky Telecom'],
];

/**
 * Crescent's visitors, passes and watchlist (B2), encrypted with the same per-organization keys the
 * API uses. Only on an organization without visits, so running the seed again changes nothing.
 */
async function seedVisits(client: PoolClient, keys: OrgKeys): Promise<void> {
  const org = orgs.crescent;
  const existing = await client.query('select 1 from visits where org_id = $1 limit 1', [org]);
  if (existing.rowCount) return;
  const db = drizzle(client) as unknown as Executor;
  const hours = (h: number | null) => (h === null ? null : new Date(Date.now() + h * 3_600_000));
  const history: SampleVisit[] = HISTORY.map(([name, company], i) => {
    const day = -24 * (1 + Math.floor(i / 4)) - 2;
    return {
      key: `h${i}` as SampleVisit['key'], name, company, purpose: i % 2 ? 'Delivery' : 'Meeting', status: 'left',
      inAt: day, outAt: day + 1 + (i % 3), expectedAt: day, passNumber: `VP-03${String(i).padStart(2, '0')}`, passFrom: day, passTo: day + 10,
      phone: `+92 301 22200${String(i).padStart(2, '0')}`, host: 'hamza',
    };
  });
  for (const [i, v] of [...SAMPLE_VISITS, ...history].entries()) {
    const idNumber = (SEED_IDS as Record<string, string>)[v.key] ?? `3520${i % 10}-${String(1000000 + i * 7919).slice(0, 7)}-${i % 10}`;
    const id = await keys.protectId(db, org, idNumber);
    const visitorId = randomUUID();
    await client.query(
      `insert into visitors (id, org_id, name, phone, company, id_type, id_number_cipher, id_number_hash, id_number_masked)
       values ($1, $2, $3, $4, $5, 'cnic', $6, $7, $8)`,
      [visitorId, org, v.name, v.phone, v.company, id.cipher, id.hash, id.masked],
    );
    const visitId = (SEED.visits as Record<string, string>)[v.key] ?? randomUUID();
    const host = users[v.host];
    await client.query(
      `insert into visits (id, org_id, visitor_id, host_id, registered_by, site_id, purpose, status, expected_at, in_at, out_at, consent_at, consent_version, created_at)
       values ($1, $2, $3, $4, $4, $5, $6, $7, $8, $9, $10, $9, case when $9::timestamptz is null then null else 'v1' end, coalesce($9, $8))`,
      [visitId, org, visitorId, host, sites.main, v.purpose, v.status, hours(v.expectedAt), hours(v.inAt), hours(v.outAt)],
    );
    const passId = randomUUID();
    const from = hours(v.passFrom)!;
    const to = hours(v.passTo)!;
    const { token, kid } = await keys.signQr(db, org, { org, pass: passId, site: sites.main, nbf: Math.floor(from.getTime() / 1000), exp: Math.floor(to.getTime() / 1000) });
    await client.query(
      `insert into passes (id, org_id, visit_id, number, qr_token, token_hash, kid, site_id, valid_from, valid_to, status, issued_by)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [passId, org, visitId, v.passNumber, token, sha256Hex(token), kid, sites.main, from, to, v.status === 'expected' ? 'active' : 'used', host],
    );
  }
  // New pass numbers continue after the sample ones.
  await client.query(`insert into org_counters (org_id, name, value) values ($1, 'pass', 500) on conflict do nothing`, [org]);
  // The mock's watchlist: a name, and an ID number (matched by keyed hash).
  const watched = await keys.protectId(db, org, SEED_IDS.watchlisted);
  await client.query(
    `insert into watchlist (org_id, name, reason_code, created_by, created_at) values ($1, 'Kashif M.', 'banned', $2, now() - interval '30 days')`,
    [org, users.sara],
  );
  await client.query(
    `insert into watchlist (org_id, id_hash, id_number_cipher, id_number_masked, reason_code, created_by, created_at)
     values ($1, $2, $3, $4, 'failed_id', $5, now() - interval '100 days')`,
    [org, watched.hash, watched.cipher, watched.masked, users.sara],
  );
}

/** The one-time gate code of Sana's invite, as in the mock (scan tests type 482102). Also fills databases seeded before B3. */
export const SEED_PASS_CODE = '482102';

async function seedPassCodes(client: PoolClient, keys: OrgKeys): Promise<void> {
  const org = orgs.crescent;
  await client.query(
    `update passes set one_time_code_hash = $1 where org_id = $2 and number = 'VP-0472' and one_time_code_hash is null`,
    [keys.passCodeHash(org, SEED_PASS_CODE), org],
  );
}

/**
 * Crescent's pending requests and alerts (B4), as in the mock: times later today, relative to the seed
 * run. Only when the organization has no requests yet, so it also fills databases seeded before B4.
 */
async function seedRequestsAndAlerts(client: PoolClient): Promise<void> {
  const org = orgs.crescent;
  const existing = await client.query('select 1 from requests where org_id = $1 limit 1', [org]);
  if (existing.rowCount) return;
  const rows: [string, string, string, string, string | null, string, number, string][] = [
    [SEED.requests.farhan, 'Farhan Qadir', 'Zenith Audit', 'Audit meeting', users.maryam, 'Maryam Noor', 5, '+92 300 4440001'],
    [SEED.requests.nadia, 'Nadia Iqbal', 'Pine Labs', 'Product demo', users.hamza, 'Hamza Ali', 3, '+92 300 4440002'],
    [SEED.requests.tariq, 'Tariq Mehmood', 'Apex Couriers', 'Delivery', null, 'Store office', 4, '+92 300 4440003'],
  ];
  for (const [i, [id, name, company, purpose, hostId, hostName, inHours, phone]] of rows.entries()) {
    await client.query(
      `insert into requests (id, org_id, host_id, host_name, site_id, visitor_name, phone, company, purpose, expected_at, requested_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, now() + make_interval(hours => $10), now() - make_interval(hours => $11))`,
      [id, org, hostId, hostName, sites.main, name, phone, company, purpose, inHours, 1 + i],
    );
  }
  await client.query(
    `insert into alerts (org_id, type, target_type, target_id, title, body, audience, at) values
       ($1, 'overstay', 'visit', $2, 'Bilal Ahmed overstayed', 'The pass expired and the visitor is still on site.', null, now() - interval '1 hour'),
       ($1, 'request', 'requests', null, '3 visitor requests', 'Waiting for approval.', 'request.decide', now() - interval '2 hours')`,
    [org, SEED.visits.bilal],
  );
}

type SeedItem = [name: string, expected: number, returned: number | null];
type SeedEquipmentPass = {
  id: string; visit: string | null; number: string; driver: string; cnic: string; phone: string; plate: string; vehicle: string;
  people: number; helper: string | null; purpose: string; scenario: string | null; direction: 'in' | 'out';
  status: 'out_on_site' | 'verified' | 'issue'; items: SeedItem[]; createdHours: number; createdBy: keyof typeof users;
  closedHours?: number; note?: string;
};

/** Crescent's equipment passes (B5), as in the mock. Only when it has none, so it also fills older databases. */
async function seedEquipment(client: PoolClient, keys: OrgKeys): Promise<void> {
  const org = orgs.crescent;
  const existing = await client.query('select 1 from equipment_passes where org_id = $1 limit 1', [org]);
  if (existing.rowCount) return;
  const db = drizzle(client) as unknown as Executor;
  const passes: SeedEquipmentPass[] = [
    { id: SEED.equipment.eq1042, visit: SEED.visits.usman, number: 'EQ-1042', driver: 'Asif Khan', cnic: '35202-5566778-1', phone: '+92 321 5550101', plate: 'LHR-6620', vehicle: 'Truck', people: 3, helper: 'Naveed', purpose: 'Event setup', scenario: 'ev_office', direction: 'in', status: 'out_on_site', items: [['Speakers', 4, null], ['Cables', 20, null]], createdHours: -2, createdBy: 'imran' },
    { id: SEED.equipment.eq1039, visit: null, number: 'EQ-1039', driver: 'Rashid Mehmood', cnic: '42101-3344556-7', phone: '+92 333 5550202', plate: 'LEA-5521', vehicle: 'Van', people: 2, helper: null, purpose: 'Vendor delivery', scenario: null, direction: 'in', status: 'verified', items: [['Water dispensers', 6, 6]], createdHours: -26, createdBy: 'imran', closedHours: -23 },
    { id: SEED.equipment.eq1040, visit: null, number: 'EQ-1040', driver: 'Zeeshan Ali', cnic: '61101-2233445-9', phone: '+92 300 5550303', plate: 'ICT-2210', vehicle: 'Pickup', people: 2, helper: 'Bilawal', purpose: 'Maintenance', scenario: null, direction: 'out', status: 'issue', items: [['Projector', 1, 1], ['Extension cords', 5, 3]], createdHours: -30, createdBy: 'hamza', closedHours: -25, note: '2 extension cords left at the hall' },
  ];
  const hours = (h: number) => new Date(Date.now() + h * 3_600_000);
  for (const p of passes) {
    const id = await keys.protectId(db, org, p.cnic);
    const { token } = await keys.signQr(db, org, { org, equipment: p.id, iat: Math.floor(hours(p.createdHours).getTime() / 1000) });
    const closed = p.closedHours === undefined ? null : hours(p.closedHours);
    await client.query(
      `insert into equipment_passes (id, org_id, visit_id, number, qr_token, driver_name, driver_id_cipher, driver_id_hash, driver_id_masked, phone, plate,
                                     vehicle_type, people, helper, purpose, scenario, direction, status, note, created_by, created_at, closed_at, mismatch_alerted_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23)`,
      [p.id, org, p.visit, p.number, token, p.driver, id.cipher, id.hash, id.masked, p.phone, p.plate, p.vehicle, p.people, p.helper, p.purpose, p.scenario,
       p.direction, p.status, p.note ?? null, users[p.createdBy], hours(p.createdHours), closed, p.status === 'issue' ? closed : null],
    );
    const counts: { itemId: string; qty: number }[] = [];
    for (const [position, [name, expected, returned]] of p.items.entries()) {
      const itemId = randomUUID();
      counts.push({ itemId, qty: returned ?? 0 });
      await client.query(
        'insert into equipment_items (id, org_id, pass_id, name, qty_expected, qty_returned, position) values ($1, $2, $3, $4, $5, $6, $7)',
        [itemId, org, p.id, name, expected, returned, position],
      );
    }
    if (closed) {
      await client.query(
        `insert into equipment_returns (org_id, pass_id, at, by_user, counts, vehicle_checks, note, partial) values ($1, $2, $3, $4, $5, '{true,true,true}', $6, false)`,
        [org, p.id, closed, users.imran, JSON.stringify(counts), p.note ?? null],
      );
    }
  }
  await client.query(`insert into org_counters (org_id, name, value) values ($1, 'equipment', 1042) on conflict do nothing`, [org]);
}

/**
 * The eight organization-type playbooks (PRD section 6), from db/playbooks.json: a copy of the app's
 * PLAYBOOKS (mobile src/features/playbooks/data.ts), which test/playbooks.spec.ts keeps equal. The
 * table is shared and read-only for the API; changes come by this seed.
 */
async function seedPlaybooks(client: PoolClient): Promise<void> {
  const playbooks = JSON.parse(readFileSync(resolve(__dirname, '../db/playbooks.json'), 'utf8')) as Record<string, { type: string; scenarios: unknown[] }>;
  for (const { type, scenarios, ...rules } of Object.values(playbooks)) {
    await client.query(
      `insert into playbooks (type, scenarios, rules) values ($1, $2, $3)
       on conflict (type) do update set scenarios = excluded.scenarios, rules = excluded.rules, updated_at = now()`,
      [type, JSON.stringify(scenarios), JSON.stringify(rules)],
    );
  }
}

if (require.main === module) {
  const url = process.env.DATABASE_OWNER_URL;
  if (!url) {
    console.error('Set DATABASE_OWNER_URL');
    process.exit(1);
  }
  seed(url)
    .then(() => console.log(`Seeded: 2 organizations, ${PEOPLE.length} accounts (password: ${SEED_PASSWORD}), sample visits`))
    .catch((e: unknown) => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(1);
    });
}
