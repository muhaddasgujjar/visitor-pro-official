/** The playbook seed (B5): the eight organization types, the same data as the app, read-only for the API. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { asTenant, expectPgError, sqlAs } from './helpers';

type Playbook = { label: string; scenarios: unknown[] };
const seeded = JSON.parse(readFileSync(join(__dirname, '../db/playbooks.json'), 'utf8')) as Record<string, Playbook>;
// Loaded at run time: the app's file is outside this package (and its type-check).
let PLAYBOOKS: Record<string, Playbook>;
beforeAll(async () => {
  const path = join(__dirname, '../../mobile/src/features/playbooks/data');
  PLAYBOOKS = ((await import(path)) as { PLAYBOOKS: Record<string, Playbook> }).PLAYBOOKS;
});

it('db/playbooks.json is the app’s PLAYBOOKS (regenerate it when the app changes)', () => {
  expect(seeded).toEqual(JSON.parse(JSON.stringify(PLAYBOOKS)));
});

it('seeds all eight types; the API role can read but not change them', async () => {
  const rows = await sqlAs('owner', (c) => c.query('select type, scenarios, rules from playbooks order by type'));
  expect(rows.rows.map((r) => r.type).sort()).toEqual(Object.keys(PLAYBOOKS).sort());
  const office = rows.rows.find((r) => r.type === 'office')!;
  expect(office.scenarios).toEqual(PLAYBOOKS.office!.scenarios);
  expect(office.rules.label).toBe(PLAYBOOKS.office!.label);

  await asTenant({}, async (c) => {
    expect((await c.query('select count(*)::int as n from playbooks')).rows[0].n).toBe(8);
  });
  // Each refused statement aborts its transaction, so each gets its own.
  for (const statement of ["update playbooks set rules = '{}' where type = 'office'", "delete from playbooks where type = 'office'", "insert into playbooks (type) values ('office')"]) {
    await asTenant({}, (c) => expectPgError(c.query(statement), '42501'));
  }
});
