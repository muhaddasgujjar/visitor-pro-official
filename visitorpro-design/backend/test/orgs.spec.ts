/** Organizations, join with code, members (last-admin rule), settings. */
import { SEED, freshOrg, newAccount, sqlAs, startApp, uniqueName, type FreshOrg, type TestApp } from './helpers';

let t: TestApp;
beforeAll(async () => {
  t = await startApp();
});
afterAll(() => t.close());

const auditActions = async (orgId: string) =>
  (await sqlAs('owner', (c) => c.query('select action from audit_log where org_id = $1 order by at, action', [orgId]))).rows.map((r) => r.action);

describe('organizations', () => {
  it('creates one with the caller as its admin, a first site and default settings', async () => {
    const p = await newAccount(t);
    const name = `Riverside ${uniqueName('r')}`;
    const res = await t.call('POST', '/orgs', { token: p.token, body: { name, type: 'hospital', size: '200+', siteName: 'Emergency Gate' } });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name, type: 'hospital', size: '200+', photoPolicy: 'optional', retentionDays: 90, role: 'admin', siteId: null });
    expect(res.body.code).toMatch(/^RIV-\d{4}$/);
    expect(res.body.sites).toEqual([{ id: expect.any(String), orgId: res.body.id, name: 'Emergency Gate' }]);
    const settings = await t.call('GET', '/settings', { token: p.token, org: res.body.id });
    expect(settings.body).toMatchObject({ requireIdScan: true, consent: true, endOfDay: '20:00', capacity: null });
  });

  it('refuses a name already used (by any organization) and bad input', async () => {
    const p = await newAccount(t);
    const taken = await t.call('POST', '/orgs', { token: p.token, body: { name: 'crescent tech park', type: 'office', size: '1-10', siteName: 'Gate' } });
    expect([taken.status, taken.body.code]).toEqual([409, 'org_name_taken']);
    const bad = await t.call('POST', '/orgs', { token: p.token, body: { name: 'X', type: 'castle', size: '1-10', siteName: 'Gate' } });
    expect(bad.body.code).toBe('validation');
  });

  it('lists my organizations with role and site (seed: one person, two roles)', async () => {
    const sara = await t.signIn('sara.qureshi');
    const res = await t.call('GET', '/orgs/mine', { token: sara.tokens.accessToken });
    expect(res.body.map((o: { name: string; role: string; siteId: string | null }) => [o.name, o.role, o.siteId])).toEqual([
      ['Crescent Tech Park', 'admin', null],
      ['Lakeview Hotel', 'staff', SEED.sites.back],
    ]);
    expect(res.body[0].sites.map((s: { name: string }) => s.name)).toEqual(['Main Gate', 'Gate 2']);
  });

  it('lets an admin edit it and make a new join code; others may not', async () => {
    const o = await freshOrg(t);
    const edit = await t.call('PATCH', `/orgs/${o.orgId}`, { token: o.admin.token, org: o.orgId, body: { type: 'factory', photoPolicy: 'required' } });
    expect(edit.body).toMatchObject({ type: 'factory', photoPolicy: 'required' });
    const staff = await t.call('PATCH', `/orgs/${o.orgId}`, { token: o.staff.token, org: o.orgId, body: { type: 'school' } });
    expect([staff.status, staff.body.code]).toEqual([403, 'forbidden']);
    const code = await t.call('POST', `/orgs/${o.orgId}/code`, { token: o.admin.token, org: o.orgId });
    expect(code.body.code).not.toBe(o.code);
    expect(await auditActions(o.orgId)).toEqual(expect.arrayContaining(['org.update', 'org.code']));
  });
});

describe('join with code', () => {
  let o: FreshOrg;
  beforeAll(async () => {
    o = await freshOrg(t);
  });

  it('asks to join, waits for an admin, and joins with the role given', async () => {
    const p = await newAccount(t, 'Junaid Joiner');
    const join = await t.call('POST', '/orgs/join', { token: p.token, body: { code: o.code.toLowerCase() } });
    expect(join.status).toBe(201);
    expect(join.body).toMatchObject({ orgId: o.orgId, userId: p.id, username: p.username, name: 'Junaid Joiner', status: 'pending' });
    expect((await t.call('POST', '/orgs/join', { token: p.token, body: { code: o.code } })).body.code).toBe('conflict');
    const mine = await t.call('GET', '/orgs/join', { token: p.token });
    expect(mine.body.map((j: { orgName: string; status: string }) => j.status)).toEqual(['pending']);
    expect(mine.body[0].orgName).toMatch(/^Org /);
    expect((await t.call('GET', '/orgs/mine', { token: p.token })).body).toEqual([]);

    const list = await t.call('GET', '/join-requests', { token: o.admin.token, org: o.orgId });
    expect(list.body.items.map((j: { id: string }) => j.id)).toEqual([join.body.id]);
    const staffList = await t.call('GET', '/join-requests', { token: o.staff.token, org: o.orgId });
    expect(staffList.body.code).toBe('forbidden');

    const ok = await t.call('POST', `/join-requests/${join.body.id}/decision`, { token: o.admin.token, org: o.orgId, body: { decision: 'approve', role: 'guard' } });
    expect(ok.body.status).toBe('approved');
    const orgs = await t.call('GET', '/orgs/mine', { token: p.token });
    expect(orgs.body.map((x: { id: string; role: string; siteId: string }) => [x.id, x.role, x.siteId])).toEqual([[o.orgId, 'guard', o.siteId]]);
    expect((await t.call('POST', `/join-requests/${join.body.id}/decision`, { token: o.admin.token, org: o.orgId, body: { decision: 'decline' } })).body.code).toBe('conflict');
    expect((await t.call('POST', '/orgs/join', { token: p.token, body: { code: o.code } })).body.message).toBe('You are already a member');
    expect(await auditActions(o.orgId)).toContain('member.join');
  });

  it('declines, and refuses unknown or replaced codes', async () => {
    const p = await newAccount(t);
    const join = await t.call('POST', '/orgs/join', { token: p.token, body: { code: o.code } });
    const no = await t.call('POST', `/join-requests/${join.body.id}/decision`, { token: o.admin.token, org: o.orgId, body: { decision: 'decline' } });
    expect(no.body.status).toBe('declined');
    expect((await t.call('GET', '/orgs/mine', { token: p.token })).body).toEqual([]);
    expect((await t.call('POST', `/join-requests/${join.body.id}/decision`, { token: o.admin.token, org: o.orgId, body: { decision: 'maybe' } })).body.code).toBe('conflict');

    const unknown = await t.call('POST', '/orgs/join', { token: p.token, body: { code: 'ZZZ-0000' } });
    expect([unknown.status, unknown.body.code]).toEqual([404, 'invalid_code']);
    const fresh = await t.call('POST', `/orgs/${o.orgId}/code`, { token: o.admin.token, org: o.orgId });
    const old = await t.call('POST', '/orgs/join', { token: p.token, body: { code: o.code } });
    expect(old.body.code).toBe('invalid_code');
    expect((await t.call('POST', '/orgs/join', { token: p.token, body: { code: fresh.body.code } })).status).toBe(201);
    o.code = fresh.body.code;
  });

  it('works with the seeded codes', async () => {
    const p = await newAccount(t);
    const res = await t.call('POST', '/orgs/join', { token: p.token, body: { code: 'CTP-4821' } });
    expect(res.body).toMatchObject({ orgId: SEED.orgs.crescent, orgName: 'Crescent Tech Park' });
  });
});

describe('members', () => {
  let o: FreshOrg;
  beforeAll(async () => {
    o = await freshOrg(t);
  });
  const as = (token: string) => ({ token, org: o.orgId });

  it('lists members (admin only) with cursor pages', async () => {
    const page1 = await t.call('GET', '/members', { ...as(o.admin.token), query: { limit: '2' } });
    expect(page1.body.items).toHaveLength(2);
    expect(page1.body.nextCursor).toEqual(expect.any(String));
    const page2 = await t.call('GET', '/members', { ...as(o.admin.token), query: { limit: '2', cursor: page1.body.nextCursor } });
    // The app asks for 200 members: held to 100, like the mock, not refused.
    const big = await t.call('GET', '/members', { ...as(o.admin.token), query: { limit: '200' } });
    expect(big.status).toBe(200);
    expect(page2.body.items.map((m: { role: string }) => m.role)).toEqual(['guard']);
    expect(page2.body.nextCursor).toBeNull();
    expect((await t.call('GET', '/members', as(o.staff.token))).body.code).toBe('forbidden');
    expect((await t.call('GET', '/members', as(o.guard.token))).body.code).toBe('forbidden');
  });

  it('looks up an account by username', async () => {
    const res = await t.call('GET', '/members/lookup', { ...as(o.admin.token), query: { username: '@SARA.QURESHI' } });
    expect(res.body).toEqual({ username: 'sara.qureshi', name: 'Sara Qureshi', member: false });
    const member = await t.call('GET', '/members/lookup', { ...as(o.admin.token), query: { username: o.staff.username } });
    expect(member.body.member).toBe(true);
    expect((await t.call('GET', '/members/lookup', { ...as(o.admin.token), query: { username: 'no.such.person' } })).status).toBe(404);
  });

  it('adds, changes and removes members with audit entries', async () => {
    const p = await newAccount(t, 'Mehwish Member');
    const add = await t.call('POST', '/members', { ...as(o.admin.token), body: { username: p.username, role: 'staff', siteId: o.siteId } });
    expect(add.body).toEqual({ userId: p.id, username: p.username, name: 'Mehwish Member', role: 'staff', siteId: o.siteId, active: true });
    expect((await t.call('POST', '/members', { ...as(o.admin.token), body: { username: p.username, role: 'staff' } })).body.code).toBe('conflict');
    expect((await t.call('POST', '/members', { ...as(o.admin.token), body: { username: 'ghost.user', role: 'staff' } })).status).toBe(404);
    expect((await t.call('POST', '/members', { ...as(o.admin.token), body: { username: p.username, role: 'owner' } })).body.code).toBe('validation');
    const upd = await t.call('PATCH', `/members/${p.id}`, { ...as(o.admin.token), body: { role: 'guard', siteId: null } });
    expect(upd.body).toMatchObject({ role: 'guard', siteId: null });
    expect((await t.call('DELETE', `/members/${p.id}`, as(o.admin.token))).status).toBe(204);
    expect((await t.call('GET', '/orgs/mine', { token: p.token })).body).toEqual([]);
    expect(await auditActions(o.orgId)).toEqual(expect.arrayContaining(['member.add', 'member.update', 'member.remove']));
  });

  it('keeps at least one active admin (last_admin)', async () => {
    for (const [method, body] of [
      ['PATCH', { role: 'staff' }],
      ['PATCH', { active: false }],
      ['DELETE', undefined],
    ] as const) {
      const res = await t.call(method, `/members/${o.admin.id}`, { ...as(o.admin.token), body });
      expect([res.status, res.body.code]).toEqual([409, 'last_admin']);
    }
    // With a second admin, the first may step down.
    await t.call('PATCH', `/members/${o.staff.id}`, { ...as(o.admin.token), body: { role: 'admin' } });
    expect((await t.call('PATCH', `/members/${o.admin.id}`, { ...as(o.admin.token), body: { role: 'staff' } })).body.role).toBe('staff');
    const last = await t.call('PATCH', `/members/${o.staff.id}`, { ...as(o.staff.token), body: { active: false } });
    expect(last.body.code).toBe('last_admin');
  });
});

describe('settings', () => {
  it('reads for every member, writes for admins, and audits each change', async () => {
    const o = await freshOrg(t);
    expect((await t.call('GET', '/settings', { token: o.guard.token, org: o.orgId })).status).toBe(200);
    expect((await t.call('PATCH', '/settings', { token: o.staff.token, org: o.orgId, body: { capacity: 10 } })).body.code).toBe('forbidden');
    const res = await t.call('PATCH', '/settings', {
      token: o.admin.token,
      org: o.orgId,
      body: { requirePhoto: true, hostApproval: true, retentionDays: 30, photoPolicy: 'required', capacity: 25, endOfDay: '18:30' },
    });
    expect(res.body).toMatchObject({ requirePhoto: true, retentionDays: 30, photoPolicy: 'required', capacity: 25, endOfDay: '18:30' });
    const audit = await sqlAs('owner', (c) => c.query("select action, summary from audit_log where org_id = $1 and action like 'settings.%' order by action", [o.orgId]));
    expect(audit.rows).toEqual([
      { action: 'settings.end_of_day', summary: 'Ayesha set the end of day to 18:30' },
      { action: 'settings.photo_policy', summary: 'Ayesha set the photo policy to required' },
      // hostApproval was already on: no entry for it.
      { action: 'settings.policy', summary: 'Ayesha turned on Require visitor photo' },
      { action: 'settings.retention', summary: 'Ayesha set ID image retention to 30 days' },
    ]);
    // The organization shows the same photo policy and retention.
    const mine = await t.call('GET', '/orgs/mine', { token: o.admin.token });
    expect(mine.body[0]).toMatchObject({ photoPolicy: 'required', retentionDays: 30 });
    for (const body of [{ retentionDays: 45 }, { endOfDay: '25:00' }, { photoPolicy: 'sometimes' }, { capacity: 0 }]) {
      expect((await t.call('PATCH', '/settings', { token: o.admin.token, org: o.orgId, body })).body.code).toBe('validation');
    }
  });
});

describe('profile', () => {
  it('reads and updates my profile', async () => {
    const p = await newAccount(t);
    const res = await t.call('PATCH', '/me', { token: p.token, body: { name: 'Updated Name', phone: '+92 321 0000000', title: 'Front desk', avatarPreset: 3 } });
    expect(res.body).toMatchObject({ name: 'Updated Name', phone: '+92 321 0000000', title: 'Front desk', avatarPreset: 3 });
    const cleared = await t.call('PATCH', '/me', { token: p.token, body: { title: null, phone: '' } });
    expect(cleared.body).toMatchObject({ title: null, phone: null });
    expect((await t.call('PATCH', '/me', { token: p.token, body: { name: 'X' } })).body.code).toBe('validation');
  });
});
