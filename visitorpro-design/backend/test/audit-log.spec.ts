/** The audit log routes (B6): listing newest first, the type filter, stable paging and the CSV export. */
import { csvCell } from '../src/audit/audit.service';
import { freshOrg, newAccount, sqlAs, startApp, type FreshOrg, type TestApp } from './helpers';

let t: TestApp;

beforeAll(async () => {
  t = await startApp();
});
afterAll(() => t.close());

const as = (o: FreshOrg, role: 'admin' | 'staff' | 'guard') => ({ token: o[role].token, org: o.orgId });

const pass = (plate: string) => ({
  driverName: 'Audit Driver', driverCnic: '35202-1234567-1', phone: '0300 1234567', plate, vehicleType: 'Van', people: 1, purpose: 'Delivery', direction: 'in', items: [{ name: 'Box', qty: 1 }],
});

/** Three equipment passes (passes) and a driver ID reveal (id_access), after the member adds (admin). */
async function orgWithAudit(): Promise<{ o: FreshOrg; passIds: string[] }> {
  const o = await freshOrg(t);
  const passIds: string[] = [];
  for (const plate of ['AUD-1001', 'AUD-1002', 'AUD-1003']) passIds.push((await t.call('POST', '/equipment', { ...as(o, 'guard'), body: pass(plate) })).body.id);
  await t.call('POST', `/equipment/${passIds[0]}/reveal-id`, as(o, 'guard'));
  return { o, passIds };
}

it('only admins read or export it', async () => {
  const o = await freshOrg(t);
  for (const role of ['staff', 'guard'] as const) {
    expect((await t.call('GET', '/audit', as(o, role))).status).toBe(403);
    expect((await t.call('GET', '/audit/export', as(o, role))).status).toBe(403);
  }
});

it('lists newest first with actor names, and filters by type', async () => {
  const { o, passIds } = await orgWithAudit();
  const all = (await t.call('GET', '/audit', as(o, 'admin'))).body.items as { action: string; type: string; actorName: string; targetId: string; at: string }[];
  expect(all.map((a) => a.at)).toEqual([...all.map((a) => a.at)].sort().reverse());
  expect(all[0]).toMatchObject({ action: 'id.view', type: 'id_access', actorName: 'Ghulam Guard', targetId: passIds[0] });
  const passes = (await t.call('GET', '/audit', { ...as(o, 'admin'), query: { type: 'passes' } })).body.items as { action: string; type: string }[];
  expect(passes.map((a) => a.action)).toEqual(['equipment.issue', 'equipment.issue', 'equipment.issue']);
  const ids = (await t.call('GET', '/audit', { ...as(o, 'admin'), query: { type: 'id_access' } })).body.items;
  expect(ids).toHaveLength(1);
  expect((await t.call('GET', '/audit', { ...as(o, 'admin'), query: { type: 'nothing' } })).body.items).toEqual([]);
});

it('pages by cursor without repeats, even while new entries arrive', async () => {
  const { o } = await orgWithAudit();
  const total = (await sqlAs('owner', (c) => c.query('select count(*)::int as n from audit_log where org_id = $1', [o.orgId]))).rows[0].n as number;
  const seen: string[] = [];
  let cursor: string | null = null;
  let round = 0;
  do {
    const page = await t.call('GET', '/audit', { ...as(o, 'admin'), query: { limit: '2', ...(cursor ? { cursor } : {}) } });
    seen.push(...page.body.items.map((a: { id: string }) => a.id));
    cursor = page.body.nextCursor;
    // A newer entry written mid-scroll does not shift the pages that follow.
    if (round++ === 0) await t.call('POST', '/equipment', { ...as(o, 'guard'), body: pass('AUD-2001') });
  } while (cursor);
  expect(new Set(seen).size).toBe(seen.length);
  expect(seen).toHaveLength(total);
  const bad = await t.call('GET', '/audit', { ...as(o, 'admin'), query: { cursor: 'not-a-cursor' } });
  expect([bad.status, bad.body.code]).toEqual([400, 'validation']);
});

it('exports CSV, logs the export, and keeps formulas out of spreadsheets', async () => {
  const o = await freshOrg(t);
  // A member whose name a spreadsheet would run: the summary starts with it.
  const sly = await newAccount(t, '=HYPERLINK Guard');
  await t.call('POST', '/members', { ...as(o, 'admin'), body: { username: sly.username, role: 'guard' } });
  await t.call('POST', '/equipment', { token: sly.token, org: o.orgId, body: pass('CSV-1001') });

  const res = await t.call('GET', '/audit/export', as(o, 'admin'));
  expect(res.status).toBe(200);
  expect(res.headers['content-type']).toBe('text/csv; charset=utf-8');
  expect(res.headers['content-disposition']).toMatch(/^attachment; filename="audit-log-\d{4}-\d{2}-\d{2}\.csv"$/);
  const lines = res.text.split('\n');
  expect(lines[0]).toBe('at,actor,action,type,target_type,target_id,summary');
  const issue = lines.find((l) => l.includes('equipment.issue'))!;
  expect(issue).toContain(`"'=HYPERLINK issued equipment pass EQ-1001 for CSV-1001"`);
  expect(res.text).not.toContain('audit.export');

  const after = (await t.call('GET', '/audit', as(o, 'admin'))).body.items;
  expect(after[0]).toMatchObject({ action: 'audit.export', type: 'admin', actorName: 'Ayesha Admin' });
  expect(after[0].summary).toBe(`Ayesha exported the audit log: ${lines.length - 1} entries`);
});

it('never shows another organization’s entries', async () => {
  const { o } = await orgWithAudit();
  const other = await freshOrg(t);
  const mine = new Set(((await t.call('GET', '/audit', { ...as(o, 'admin'), query: { limit: '100' } })).body.items as { id: string }[]).map((a) => a.id));
  const theirs = (await t.call('GET', '/audit', { ...as(other, 'admin'), query: { limit: '100' } })).body.items as { id: string }[];
  expect(theirs.some((a) => mine.has(a.id))).toBe(false);
  expect((await t.call('GET', '/audit/export', as(other, 'admin'))).text).not.toContain('AUD-');
});

it('csvCell quotes, doubles quotes and defuses formulas', () => {
  expect(csvCell('plain')).toBe('"plain"');
  expect(csvCell('say "hi"')).toBe('"say ""hi"""');
  for (const lead of ['=', '+', '-', '@', '\t', '\r']) expect(csvCell(`${lead}x`)).toBe(`"'${lead}x"`);
});
