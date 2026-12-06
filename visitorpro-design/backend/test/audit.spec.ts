/** The audit log is append-only: the app role may insert and read, never update or delete. */
import { asTenant, freshOrg, sqlAs, startApp, type FreshOrg, type TestApp } from './helpers';

let t: TestApp;
let o: FreshOrg;

beforeAll(async () => {
  t = await startApp();
  o = await freshOrg(t);
});
afterAll(() => t.close());

it('writes audit entries for admin actions', async () => {
  const res = await sqlAs('owner', (c) => c.query('select action, type, summary from audit_log where org_id = $1 order by at', [o.orgId]));
  expect(res.rows.map((r) => r.action)).toEqual(['member.add', 'member.add']);
  expect(res.rows[0].summary).toBe('Ayesha added Saad Staff to the team');
});

it('has no update, delete or truncate grant for the app role', async () => {
  const grants = await sqlAs('owner', (c) =>
    c.query("select privilege_type from information_schema.role_table_grants where table_name = 'audit_log' and grantee = 'vp_app' order by 1"),
  );
  expect(grants.rows.map((r) => r.privilege_type)).toEqual(['INSERT', 'SELECT']);
});

it('refuses to change or remove an entry, even in its own organization', async () => {
  const scope = { userId: o.admin.id, orgId: o.orgId };
  await expect(asTenant(scope, (c) => c.query("update audit_log set summary = 'nothing happened'"))).rejects.toMatchObject({ code: '42501' });
  await expect(asTenant(scope, (c) => c.query('delete from audit_log'))).rejects.toMatchObject({ code: '42501' });
  await expect(asTenant(scope, (c) => c.query('truncate audit_log'))).rejects.toMatchObject({ code: '42501' });
  const left = await sqlAs('owner', (c) => c.query('select count(*)::int as n from audit_log where org_id = $1', [o.orgId]));
  expect(left.rows[0].n).toBe(2);
});

it('lets the app role append in its own organization', async () => {
  await asTenant({ userId: o.admin.id, orgId: o.orgId }, (c) =>
    c.query("insert into audit_log (org_id, actor_id, action, type, target_type, target_id, summary) values ($1, $2, 'test', 'admin', 'org', $3, 'test entry')", [o.orgId, o.admin.id, o.orgId]),
  );
});
