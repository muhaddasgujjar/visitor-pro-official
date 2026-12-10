/** W5: an organization's own playbook on top of its type's defaults. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { asTenant, expectPgError, freshOrg, startApp, type FreshOrg, type TestApp } from './helpers';

let t: TestApp;
beforeAll(async () => {
  t = await startApp();
});
afterAll(() => t.close());

const seeded = JSON.parse(readFileSync(join(__dirname, '../db/playbooks.json'), 'utf8')) as Record<string, { scenarios: { id: string }[]; purposes: string[] }>;
const as = (o: FreshOrg, role: 'admin' | 'staff' | 'guard') => ({ token: o[role].token, org: o.orgId });

async function current(o: FreshOrg) {
  const res = await t.call('GET', '/playbook', as(o, 'guard'));
  expect(res.status).toBe(200);
  return res.body;
}

function edit(o: FreshOrg, body: unknown, role: 'admin' | 'staff' | 'guard' = 'admin') {
  return t.call('PUT', '/playbook', { ...as(o, role), body });
}

const editable = (p: { purposes: string[]; equipmentPurposes: string[]; rules: unknown[]; scenarios: Record<string, unknown>[] }) => ({
  purposes: p.purposes,
  equipmentPurposes: p.equipmentPurposes,
  rules: p.rules,
  scenarios: p.scenarios,
});

it('every member reads the type defaults until an admin edits them', async () => {
  const o = await freshOrg(t);
  const pb = await current(o);
  expect(pb).toMatchObject({ customized: false, updatedAt: null, updatedByName: null });
  expect(pb.playbook.type).toBe('office');
  expect(pb.playbook.scenarios.map((s: { id: string }) => s.id)).toEqual(seeded.office!.scenarios.map((s) => s.id));
  expect(pb.playbook.label).toBe('Office');
});

it('admins change purposes, rules and scenarios; others cannot', async () => {
  const o = await freshOrg(t);
  const pb = (await current(o)).playbook;
  const body = {
    ...editable(pb),
    purposes: ['  Board meeting ', 'Audit'],
    rules: [{ label: 'Parking', value: 'Basement only' }],
    scenarios: [...pb.scenarios.slice(0, 1), { id: 'custom-1', name: 'Auditor', description: '', equipmentPass: false, fields: [{ label: 'Firm', placeholder: 'e.g. KPMG' }], checklist: ['Letter of engagement seen'] }],
  };
  for (const role of ['staff', 'guard'] as const) expect((await edit(o, body, role)).status).toBe(403);

  const res = await edit(o, body);
  expect(res.status).toBe(200);
  expect(res.body).toMatchObject({ customized: true, updatedByName: 'Ayesha Admin' });
  expect(res.body.playbook.purposes).toEqual(['Board meeting', 'Audit']);
  // The type's own parts stay.
  expect(res.body.playbook.label).toBe('Office');

  const seen = await current(o);
  expect(seen.playbook.scenarios.map((s: { name: string }) => s.name)).toEqual([pb.scenarios[0].name, 'Auditor']);
  expect(seen.playbook.rules).toEqual([{ label: 'Parking', value: 'Basement only' }]);

  const audit = await t.call('GET', '/audit', { ...as(o, 'admin'), query: { type: 'admin' } });
  expect(audit.body.items[0]).toMatchObject({ action: 'playbook.update', summary: 'Ayesha updated the playbook: 2 scenarios, 2 visit purposes' });
});

it('refuses empty, duplicate and oversized lists', async () => {
  const o = await freshOrg(t);
  const pb = editable((await current(o)).playbook);
  const bad = [
    { ...pb, purposes: [] },
    { ...pb, purposes: ['Meeting', 'meeting'] },
    { ...pb, purposes: ['x'.repeat(61)] },
    { ...pb, scenarios: [] },
    { ...pb, scenarios: [pb.scenarios[0], pb.scenarios[0]] },
    { ...pb, scenarios: [{ ...pb.scenarios[0], id: 'Has Spaces' }] },
    { ...pb, scenarios: [{ ...pb.scenarios[0], checklist: Array.from({ length: 13 }, (_, i) => `Item ${i}`) }] },
    { ...pb, rules: [{ label: '', value: 'x' }] },
    { purposes: pb.purposes },
  ];
  for (const body of bad) expect((await edit(o, body)).status).toBe(400);
  expect((await current(o)).customized).toBe(false);
});

it('resets to the defaults, and a type change brings the new type’s defaults', async () => {
  const o = await freshOrg(t);
  const pb = editable((await current(o)).playbook);
  await edit(o, { ...pb, purposes: ['Only this'] });

  // A new type: its defaults apply, the office edit is kept but not used.
  await t.call('PATCH', `/orgs/${o.orgId}`, { ...as(o, 'admin'), body: { type: 'hotel' } });
  const hotel = await current(o);
  expect(hotel).toMatchObject({ customized: false });
  expect(hotel.playbook.purposes).toEqual(seeded.hotel!.purposes);
  await t.call('PATCH', `/orgs/${o.orgId}`, { ...as(o, 'admin'), body: { type: 'office' } });
  expect((await current(o)).playbook.purposes).toEqual(['Only this']);

  const reset = await t.call('DELETE', '/playbook', as(o, 'admin'));
  expect(reset.status).toBe(200);
  expect(reset.body.customized).toBe(false);
  expect(reset.body.playbook.purposes).toEqual(seeded.office!.purposes);
  expect((await t.call('DELETE', '/playbook', as(o, 'guard'))).status).toBe(403);
  const audit = await t.call('GET', '/audit', { ...as(o, 'admin'), query: { q: 'playbook' } });
  expect(audit.body.items[0]).toMatchObject({ action: 'playbook.reset', summary: 'Ayesha reset the playbook to the defaults' });
});

it('one organization never sees or writes another’s playbook', async () => {
  const a = await freshOrg(t);
  const b = await freshOrg(t);
  await edit(a, { ...editable((await current(a)).playbook), purposes: ['A only'] });
  expect((await current(b)).customized).toBe(false);
  await asTenant({ orgId: b.orgId }, async (c) => {
    expect((await c.query('select count(*)::int as n from org_playbooks')).rows[0].n).toBe(0);
  });
  await asTenant({ orgId: b.orgId }, (c) =>
    expectPgError(
      c.query(`insert into org_playbooks (org_id, base_type, purposes, equipment_purposes, rules, scenarios) values ($1, 'office', '[]', '[]', '[]', '[]')`, [a.orgId]),
      '42501',
    ),
  );
});
