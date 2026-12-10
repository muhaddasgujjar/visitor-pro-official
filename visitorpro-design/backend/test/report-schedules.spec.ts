/** W4: scheduled report emails (routes and the worker's sweep) and audit search. */
import { MemoryTransport, TRANSPORT } from '../src/delivery/transport';
import { periodLabel } from '../src/reports/report-email';
import { Sweeps } from '../src/worker/sweeps';
import { freshOrg, newAccount, sqlAs, startApp, type FreshOrg, type TestApp } from './helpers';

let t: TestApp;
const TZ = process.env.APP_TIMEZONE ?? 'Asia/Karachi';

beforeAll(async () => {
  t = await startApp();
});
afterAll(() => t.close());

const as = (o: FreshOrg, role: 'admin' | 'staff' | 'guard') => ({ token: o[role].token, org: o.orgId });
const transport = () => t.worker.get(TRANSPORT) as MemoryTransport;
const sweeps = () => t.worker.get(Sweeps);

/** Wall-clock parts of an instant on APP_TIMEZONE. */
function local(iso: string) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value;
  return { weekday: get('weekday'), day: Number(get('day')), hour: Number(get('hour')), minute: Number(get('minute')) };
}

async function makeDue(orgId: string, range: string) {
  await sqlAs('owner', (c) => c.query(`update report_schedules set next_run_at = now() - interval '1 minute' where org_id = $1 and range = $2`, [orgId, range]));
}

describe('report schedules', () => {
  it('only admins read or change them', async () => {
    const o = await freshOrg(t);
    for (const role of ['staff', 'guard'] as const) {
      expect((await t.call('GET', '/reports/schedules', as(o, role))).status).toBe(403);
      expect((await t.call('PUT', '/reports/schedules/daily', { ...as(o, role), body: { enabled: false, recipients: [] } })).status).toBe(403);
    }
  });

  it('starts off for every range, and plans the next send at 07:00 when turned on', async () => {
    const o = await freshOrg(t);
    const list = await t.call('GET', '/reports/schedules', as(o, 'admin'));
    expect(list.body).toEqual(['daily', 'weekly', 'monthly'].map((range) => ({ range, enabled: false, recipients: [], nextRunAt: null, lastSentAt: null })));

    const weekly = await t.call('PUT', '/reports/schedules/weekly', { ...as(o, 'admin'), body: { enabled: true, recipients: [o.admin.id] } });
    expect(weekly.status).toBe(200);
    expect(weekly.body).toMatchObject({ range: 'weekly', enabled: true, recipients: [o.admin.id], lastSentAt: null });
    expect(Date.parse(weekly.body.nextRunAt)).toBeGreaterThan(Date.now());
    expect(Date.parse(weekly.body.nextRunAt) - Date.now()).toBeLessThanOrEqual(7 * 86_400_000);
    expect(local(weekly.body.nextRunAt)).toMatchObject({ weekday: 'Mon', hour: 7, minute: 0 });

    const monthly = await t.call('PUT', '/reports/schedules/monthly', { ...as(o, 'admin'), body: { enabled: true, recipients: [o.admin.id] } });
    expect(local(monthly.body.nextRunAt)).toMatchObject({ day: 1, hour: 7, minute: 0 });

    const audit = await t.call('GET', '/audit', { ...as(o, 'admin'), query: { type: 'admin' } });
    expect(audit.body.items[0]).toMatchObject({ action: 'report.schedule', targetId: 'monthly', summary: 'Ayesha set the monthly report email to 1 person' });

    const off = await t.call('PUT', '/reports/schedules/weekly', { ...as(o, 'admin'), body: { enabled: false, recipients: [o.admin.id] } });
    expect(off.body).toMatchObject({ enabled: false, nextRunAt: null, recipients: [o.admin.id] });
  });

  it('keeps the planned time while recipients change', async () => {
    const o = await freshOrg(t);
    const first = await t.call('PUT', '/reports/schedules/daily', { ...as(o, 'admin'), body: { enabled: true, recipients: [o.admin.id] } });
    const second = await t.call('PUT', '/reports/schedules/daily', { ...as(o, 'admin'), body: { enabled: true, recipients: [o.admin.id, o.admin.id] } });
    expect(second.body.nextRunAt).toBe(first.body.nextRunAt);
    expect(second.body.recipients).toEqual([o.admin.id]);
  });

  it('sends only to active admins of the organization, at least one when on', async () => {
    const o = await freshOrg(t);
    const other = await freshOrg(t);
    const put = (body: unknown, range = 'daily') => t.call('PUT', `/reports/schedules/${range}`, { ...as(o, 'admin'), body });
    expect((await put({ enabled: true, recipients: [] })).status).toBe(400);
    expect((await put({ enabled: true, recipients: [o.staff.id] })).status).toBe(400);
    expect((await put({ enabled: true, recipients: [other.admin.id] })).status).toBe(400);
    expect((await put({ enabled: true, recipients: ['not-an-id'] })).status).toBe(400);
    expect((await put({ enabled: true, recipients: [o.admin.id] }, 'yearly')).status).toBe(404);
    // Nothing of another organization is visible.
    expect((await t.call('GET', '/reports/schedules', as(other, 'admin'))).body.every((s: { enabled: boolean }) => !s.enabled)).toBe(true);
  });

  it('the worker mails the closed period as a PDF when due, then plans the next one', async () => {
    const o = await freshOrg(t);
    // A second admin, then a demoted one: only current admins get it.
    const second = await newAccount(t, 'Bilal Admin');
    await t.call('POST', '/members', { ...as(o, 'admin'), body: { username: second.username, role: 'admin' } });
    await t.call('PUT', '/reports/schedules/daily', { ...as(o, 'admin'), body: { enabled: true, recipients: [o.admin.id, second.id] } });
    await t.call('PATCH', `/members/${second.id}`, { ...as(o, 'admin'), body: { role: 'staff' } });
    // Not due yet: nothing.
    expect(await sweeps().reportMail(o.orgId)).toBe(0);

    await makeDue(o.orgId, 'daily');
    expect(await sweeps().reportMail(o.orgId)).toBe(1);
    // Sent once: the next run is tomorrow morning.
    expect(await sweeps().reportMail(o.orgId)).toBe(0);
    await t.drain();

    const mails = transport().sent.filter((m) => m.kind === 'email' && (m.to === `${o.admin.username}@example.com` || m.to === `${second.username}@example.com`));
    expect(mails).toHaveLength(1);
    const mail = mails[0]!;
    if (mail.kind !== 'email') throw new Error('not an email');
    expect(mail.to).toBe(`${o.admin.username}@example.com`);
    expect(mail.subject).toMatch(/^Daily report: Org /);
    expect(mail.attachments).toEqual([expect.stringMatching(/^visitorpro-daily-\d{4}-\d{2}-\d{2}\.pdf$/)]);
    expect(mail.html).toContain('Checked in');
    // The whole of yesterday.
    const yesterday = periodLabel({ from: new Date(Date.now() - 86_400_000).toISOString(), to: new Date(Date.now() - 86_400_000 + 1).toISOString() }, TZ);
    expect(mail.subject).toContain(yesterday);

    const [s] = (await t.call('GET', '/reports/schedules', as(o, 'admin'))).body;
    expect(Date.parse(s.lastSentAt)).toBeLessThanOrEqual(Date.now());
    expect(Date.parse(s.nextRunAt)).toBeGreaterThan(Date.now());
    expect(local(s.nextRunAt)).toMatchObject({ hour: 7, minute: 0 });
  });

  it('moves on without sending when nobody is left to send to', async () => {
    const o = await freshOrg(t);
    const second = await newAccount(t, 'Hina Admin');
    await t.call('POST', '/members', { ...as(o, 'admin'), body: { username: second.username, role: 'admin' } });
    await t.call('PUT', '/reports/schedules/weekly', { ...as(o, 'admin'), body: { enabled: true, recipients: [second.id] } });
    await t.call('DELETE', `/members/${second.id}`, as(o, 'admin'));
    await makeDue(o.orgId, 'weekly');
    expect(await sweeps().reportMail(o.orgId)).toBe(0);
    const s = (await t.call('GET', '/reports/schedules', as(o, 'admin'))).body[1];
    expect(s.lastSentAt).toBeNull();
    expect(Date.parse(s.nextRunAt)).toBeGreaterThan(Date.now());
  });
});

describe('audit search', () => {
  it('finds entries by words and a time window, and the export keeps the filters but not the words', async () => {
    const o = await freshOrg(t);
    await t.call('PUT', '/reports/schedules/daily', { ...as(o, 'admin'), body: { enabled: true, recipients: [o.admin.id] } });
    await t.call('PATCH', '/settings', { ...as(o, 'admin'), body: { capacity: 40 } });
    const q = (query: Record<string, string>) => t.call('GET', '/audit', { ...as(o, 'admin'), query });

    const hit = await q({ q: 'REPORT email' });
    expect(hit.body.items.map((a: { action: string }) => a.action)).toEqual(['report.schedule']);
    // By the actor's name, and LIKE wildcards are plain characters.
    expect((await q({ q: 'ayesha' })).body.items.length).toBeGreaterThanOrEqual(2);
    expect((await q({ q: '%' })).body.items).toEqual([]);
    // The window: nothing in the future, everything since an hour ago.
    expect((await q({ from: new Date(Date.now() + 60_000).toISOString() })).body.items).toEqual([]);
    expect((await q({ from: new Date(Date.now() - 3_600_000).toISOString(), q: 'report' })).body.items).toHaveLength(1);
    expect((await q({ to: 'yesterday' })).status).toBe(400);

    const csv = await t.call('GET', '/audit/export', { ...as(o, 'admin'), query: { q: 'report email', type: 'admin' } });
    expect(csv.text.trim().split('\n')).toHaveLength(2);
    const after = await q({ type: 'admin' });
    expect(after.body.items[0]).toMatchObject({ action: 'audit.export', summary: 'Ayesha exported the audit log (admin, search): 1 entries' });
  });
});
