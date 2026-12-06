/**
 * Tenant isolation (PRD section 9): attempts to read or write another organization's rows must fail,
 * through the API and directly in SQL as the app role. Also the account tables (decision 1).
 */
import type { Client } from 'pg';

import { SEED, asTenant, freshOrg, newAccount, sqlAs, startApp, type FreshOrg, type TestApp } from './helpers';

let t: TestApp;
let a: FreshOrg;
let b: FreshOrg;

beforeAll(async () => {
  t = await startApp();
  a = await freshOrg(t);
  b = await freshOrg(t);
});
afterAll(() => t.close());

const count = async (c: Client, q: string, params: unknown[] = []) => Number((await c.query(`select count(*)::int as n from (${q}) x`, params)).rows[0].n);

describe('through the API', () => {
  it('refuses an organization the caller does not belong to (wrong_org)', async () => {
    for (const [method, path] of [
      ['GET', '/members'],
      ['GET', '/settings'],
      ['GET', '/join-requests'],
    ] as const) {
      const res = await t.call(method, path, { token: a.admin.token, org: b.orgId });
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('wrong_org');
    }
  });

  it('refuses writes to another organization', async () => {
    const patch = await t.call('PATCH', `/orgs/${b.orgId}`, { token: a.admin.token, org: b.orgId, body: { name: 'Taken over' } });
    expect(patch.body.code).toBe('wrong_org');
    // Own organization in the header, the other one in the path.
    const mismatch = await t.call('PATCH', `/orgs/${b.orgId}`, { token: a.admin.token, org: a.orgId, body: { name: 'Taken over' } });
    expect(mismatch.status).toBe(403);
    expect(mismatch.body.code).toBe('wrong_org');
    const code = await t.call('POST', `/orgs/${b.orgId}/code`, { token: a.admin.token, org: a.orgId });
    expect(code.body.code).toBe('wrong_org');
    const settings = await t.call('PATCH', '/settings', { token: a.admin.token, org: b.orgId, body: { capacity: 1 } });
    expect(settings.body.code).toBe('wrong_org');
  });

  it("cannot reach another organization's members through its own organization", async () => {
    const update = await t.call('PATCH', `/members/${b.staff.id}`, { token: a.admin.token, org: a.orgId, body: { role: 'admin' } });
    expect(update.status).toBe(404);
    const remove = await t.call('DELETE', `/members/${b.guard.id}`, { token: a.admin.token, org: a.orgId });
    expect(remove.status).toBe(404);
    const members = await t.call('GET', '/members', { token: a.admin.token, org: a.orgId });
    expect(members.body.items.map((m: { userId: string }) => m.userId)).not.toContain(b.staff.id);
  });

  it('refuses a site of another organization', async () => {
    const res = await t.call('PATCH', `/members/${a.staff.id}`, { token: a.admin.token, org: a.orgId, body: { siteId: b.siteId } });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('validation');
  });

  it('treats a malformed X-Org-Id as wrong_org', async () => {
    const res = await t.call('GET', '/settings', { token: a.admin.token, org: "x'; drop table users; --" });
    expect(res.body.code).toBe('wrong_org');
  });

  it('only lists the caller’s own organizations', async () => {
    const res = await t.call('GET', '/orgs/mine', { token: a.admin.token });
    expect(res.body.map((o: { id: string }) => o.id)).toEqual([a.orgId]);
  });
});

describe('in SQL, as the app role', () => {
  it('is not a superuser, not the owner and cannot bypass row-level security', async () => {
    const role = await sqlAs('app', (c) => c.query('select rolsuper, rolbypassrls from pg_roles where rolname = current_user'));
    expect(role.rows[0]).toEqual({ rolsuper: false, rolbypassrls: false });
    const owned = await sqlAs('app', (c) => c.query("select count(*)::int as n from pg_tables where tableowner = current_user and schemaname in ('public','account')"));
    expect(owned.rows[0].n).toBe(0);
  });

  it('has row-level security on every table', async () => {
    const res = await sqlAs('owner', (c) =>
      c.query(`select n.nspname || '.' || c.relname as t from pg_class c join pg_namespace n on n.oid = c.relnamespace
               where c.relkind = 'r' and n.nspname in ('public','account') and not c.relrowsecurity`),
    );
    expect(res.rows).toEqual([]);
  });

  it('has org_id on every public table except users and playbooks', async () => {
    const res = await sqlAs('owner', (c) =>
      c.query(`select table_name from information_schema.tables t where table_schema = 'public' and table_type = 'BASE TABLE'
               and table_name not in ('users','playbooks','organizations')
               and not exists (select 1 from information_schema.columns c where c.table_schema = 'public' and c.table_name = t.table_name and c.column_name = 'org_id')`),
    );
    expect(res.rows).toEqual([]);
  });

  it("sees no rows of another organization, even without a filter", async () => {
    await asTenant({ userId: a.admin.id, orgId: a.orgId }, async (c) => {
      expect(await count(c, 'select * from memberships where org_id = $1', [b.orgId])).toBe(0);
      expect(await count(c, 'select * from sites where org_id = $1', [b.orgId])).toBe(0);
      expect(await count(c, 'select * from org_settings where org_id = $1', [b.orgId])).toBe(0);
      expect(await count(c, 'select * from organizations where id = $1', [b.orgId])).toBe(0);
      expect(await count(c, 'select * from audit_log where org_id = $1', [b.orgId])).toBe(0);
      expect(await count(c, 'select * from org_settings')).toBe(1);
      // The seed organizations are invisible too.
      expect(await count(c, 'select * from memberships where org_id = $1', [SEED.orgs.crescent])).toBe(0);
    });
  });

  it('sees nothing at all without a tenant', async () => {
    await asTenant({}, async (c) => {
      for (const table of ['organizations', 'sites', 'memberships', 'join_requests', 'org_settings', 'audit_log', 'visits', 'passes']) {
        expect(await count(c, `select * from ${table}`)).toBe(0);
      }
    });
  });

  it("cannot insert into another organization", async () => {
    const tries: [string, unknown[]][] = [
      ['insert into memberships (org_id, user_id, role) values ($1, $2, $3)', [b.orgId, a.admin.id, 'admin']],
      ['insert into sites (org_id, name) values ($1, $2)', [b.orgId, 'Sneaky gate']],
      ["insert into audit_log (org_id, actor_id, action, type, target_type, target_id, summary) values ($1, $2, 'x', 'admin', 'org', 'x', 'x')", [b.orgId, a.admin.id]],
      ["insert into alerts (org_id, type, target_type, title, body) values ($1, 'request', 'requests', 't', 'b')", [b.orgId]],
    ];
    for (const [q, params] of tries) {
      await expect(asTenant({ userId: a.admin.id, orgId: a.orgId }, (c) => c.query(q, params))).rejects.toMatchObject({ code: '42501' });
    }
  });

  it("cannot update or delete another organization's rows (zero rows touched)", async () => {
    await asTenant({ userId: a.admin.id, orgId: a.orgId }, async (c) => {
      expect((await c.query("update organizations set name = 'Mine now' where id = $1", [b.orgId])).rowCount).toBe(0);
      expect((await c.query("update memberships set role = 'guard' where org_id = $1", [b.orgId])).rowCount).toBe(0);
      expect((await c.query('delete from memberships where org_id = $1', [b.orgId])).rowCount).toBe(0);
      expect((await c.query('delete from sites where org_id = $1', [b.orgId])).rowCount).toBe(0);
    });
    // Moving one of its own rows into the other organization is refused by the check.
    await expect(
      asTenant({ userId: a.admin.id, orgId: a.orgId }, (c) => c.query('update sites set org_id = $1 where org_id = $2', [b.orgId, a.orgId])),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('refuses a child row that points at another organization’s parent (composite foreign key)', async () => {
    // A membership in organization A whose site belongs to B.
    await expect(
      asTenant({ userId: a.admin.id, orgId: a.orgId }, (c) =>
        c.query('insert into memberships (org_id, user_id, role, site_id) values ($1, $2, $3, $4)', [a.orgId, b.admin.id, 'staff', b.siteId]),
      ),
    ).rejects.toMatchObject({ code: '23503' });
    // An alert read in A pointing at an alert of B (made by the owner, which bypasses RLS).
    const alertId = await sqlAs('owner', async (c) =>
      (await c.query("insert into alerts (org_id, type, target_type, title, body) values ($1, 'request', 'requests', 't', 'b') returning id", [b.orgId])).rows[0].id as string,
    );
    await expect(
      asTenant({ userId: a.admin.id, orgId: a.orgId }, (c) => c.query('insert into alert_reads (org_id, alert_id, user_id) values ($1, $2, $3)', [a.orgId, alertId, a.admin.id])),
    ).rejects.toMatchObject({ code: '23503' });
  });

  it('never reads password hashes or lockout state', async () => {
    await expect(asTenant({ userId: a.admin.id }, (c) => c.query('select password_hash from users'))).rejects.toMatchObject({ code: '42501' });
    await expect(asTenant({ userId: a.admin.id }, (c) => c.query('select failed_logins from users'))).rejects.toMatchObject({ code: '42501' });
    await expect(asTenant({ userId: a.admin.id }, (c) => c.query('select * from users'))).rejects.toMatchObject({ code: '42501' });
  });

  it('updates only its own user row', async () => {
    await asTenant({ userId: a.admin.id }, async (c) => {
      expect((await c.query("update users set name = 'Renamed' where id = $1", [b.admin.id])).rowCount).toBe(0);
      expect((await c.query("update users set name = 'Renamed' where id = $1", [a.admin.id])).rowCount).toBe(1);
    });
  });
});

describe('account tables', () => {
  it('cannot be read directly by the app role (sessions, refresh tokens, resets)', async () => {
    for (const table of ['account.sessions', 'account.refresh_tokens', 'account.password_resets', 'account.reset_requests']) {
      await expect(asTenant({ userId: a.admin.id }, (c) => c.query(`select * from ${table}`))).rejects.toMatchObject({ code: '42501' });
    }
  });

  it("keeps one user's devices and idempotency keys from another", async () => {
    const other = await newAccount(t);
    await sqlAs('app', async (c) => {
      await c.query('begin');
      await c.query("select set_config('app.user_id', $1, true)", [a.admin.id]);
      await c.query("insert into account.devices (token, user_id, platform) values ('ExponentPushToken[a]', $1, 'android')", [a.admin.id]);
      await c.query('commit');
    });
    await asTenant({ userId: other.id }, async (c) => {
      expect(await count(c, 'select * from account.devices')).toBe(0);
      expect(await count(c, 'select * from account.idempotency_keys')).toBe(0);
      expect((await c.query('delete from account.devices')).rowCount).toBe(0);
    });
    await expect(
      asTenant({ userId: other.id }, (c) => c.query("insert into account.devices (token, user_id, platform) values ('ExponentPushToken[b]', $1, 'ios')", [a.admin.id])),
    ).rejects.toMatchObject({ code: '42501' });
    await asTenant({ userId: a.admin.id }, async (c) => {
      expect(await count(c, 'select * from account.devices')).toBe(1);
      expect(await count(c, 'select * from account.idempotency_keys')).toBeGreaterThan(0);
    });
  });

  it("cannot revoke another account's sessions unless an admin of a shared organization", async () => {
    await expect(
      asTenant({ userId: a.staff.id, orgId: a.orgId }, (c) => c.query("select account.revoke_user_sessions($1, 'member_disabled')", [a.guard.id])),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(
      asTenant({ userId: a.admin.id, orgId: a.orgId }, (c) => c.query("select account.revoke_user_sessions($1, 'member_disabled')", [b.staff.id])),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('reads playbooks but cannot change them', async () => {
    await expect(asTenant({}, (c) => c.query("insert into playbooks (type) values ('office')"))).rejects.toMatchObject({ code: '42501' });
    await expect(asTenant({}, (c) => c.query('delete from playbooks'))).rejects.toMatchObject({ code: '42501' });
    await asTenant({}, (c) => c.query('select * from playbooks'));
  });
});
