/** Pre-booking, passes and scanning (B3), against Postgres. */
import { randomUUID } from 'node:crypto';

import { verifyQr } from '../src/keys/org-keys';
import { SEED_PASS_CODE } from '../scripts/seed';
import { SEED, asTenant, freshOrg, sqlAs, startApp, type FreshOrg, type TestApp } from './helpers';

let t: TestApp;
let imran: string; // Crescent guard
const crescent = SEED.orgs.crescent;

beforeAll(async () => {
  t = await startApp();
  imran = (await t.signIn('imran.shah')).tokens.accessToken;
});
afterAll(() => t.close());

const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
const phone = () => `+92 300 ${Math.floor(1000000 + Math.random() * 8999999)}`;

type Who = { token: string; org: string };
const as = (o: FreshOrg, role: 'admin' | 'staff' | 'guard'): Who => ({ token: o[role].token, org: o.orgId });

async function invite(who: Who, extra: Record<string, unknown> = {}) {
  const res = await t.call('POST', '/invites', {
    ...who,
    body: { name: `Guest ${randomUUID().slice(0, 8)}`, phone: phone(), purpose: 'Meeting', expectedAt: inHours(0.5), channel: 'sms', ...extra },
  });
  expect(res.status).toBe(201);
  return res.body as { visit: { id: string; status: string; visitor: { name: string } }; pass: { id: string; number: string; qrToken: string; siteId: string }; deliveredVia: string };
}

/** The one-time code in the last message sent to a phone or address. */
async function codeSentTo(to: string): Promise<string> {
  await t.drain();
  const msg = [...t.messages()].reverse().find((m) => m.to === to);
  return /code:?\*? (\d{6})/.exec(msg?.text ?? '')![1]!;
}

describe('pre-booking', () => {
  it('books an expected visit with a signed pass and sends the code', async () => {
    const o = await freshOrg(t);
    const to = phone();
    const res = await invite(as(o, 'staff'), { phone: to, company: 'Acme', email: 'guest@example.com' });
    expect(res.visit).toMatchObject({ status: 'expected', hostId: o.staff.id, hostName: 'Saad Staff', passNumber: res.pass.number });
    expect(res.pass).toMatchObject({ status: 'active', siteId: o.siteId });
    expect(res.deliveredVia).toBe('sms');
    expect((await codeSentTo(to))).toMatch(/^\d{6}$/);

    // The token verifies with the published key named in its header.
    const keys = await t.call('GET', '/passes/keys', as(o, 'guard'));
    expect(keys.body.keys).toHaveLength(1);
    const payload = verifyQr(res.pass.qrToken, keys.body.keys[0].publicKey);
    expect(payload).toMatchObject({ org: o.orgId, pass: res.pass.id, site: o.siteId, kid: keys.body.keys[0].kid });
    expect(payload!.exp - payload!.nbf).toBe(10 * 3600);

    const audit = await sqlAs('owner', (c) => c.query("select type, summary from audit_log where org_id = $1 and action = 'pass.issue'", [o.orgId]));
    expect(audit.rows).toEqual([{ type: 'passes', summary: expect.stringContaining(`issued pass ${res.pass.number}`) }]);
    // Only the code's hash is stored.
    const stored = await sqlAs('owner', (c) => c.query('select one_time_code_hash from passes where id = $1', [res.pass.id]));
    expect(stored.rows[0].one_time_code_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('falls back from WhatsApp to SMS, and needs an address to send by email', async () => {
    const o = await freshOrg(t);
    const fallback = await invite(as(o, 'admin'), { phone: '+92 300 1230000', channel: 'whatsapp' });
    expect(fallback.deliveredVia).toBe('sms');
    const wa = await invite(as(o, 'admin'), { channel: 'whatsapp' });
    expect(wa.deliveredVia).toBe('whatsapp');
    const noEmail = await t.call('POST', '/invites', { ...as(o, 'admin'), body: { name: 'A', phone: '03001234567', purpose: 'x', expectedAt: inHours(1), channel: 'email' } });
    expect([noEmail.status, noEmail.body.message]).toEqual([400, 'An email address is needed to send by email']);
  });

  it('refuses bad invites with the mock messages', async () => {
    const o = await freshOrg(t);
    const ok = { name: 'A', phone: '03001234567', purpose: 'x', expectedAt: inHours(1), channel: 'sms' };
    for (const [body, message] of [
      [{ ...ok, name: '' }, 'Name, purpose and time are required'],
      [{ ...ok, phone: '12345' }, 'Enter a mobile number like +92 300 1234567'],
      [{ ...ok, channel: 'fax' }, 'Channel must be whatsapp, sms or email'],
      [{ ...ok, email: 'nope' }, 'Enter a valid email address'],
      [{ ...ok, expectedAt: inHours(-1) }, 'Pick a time that has not passed'],
      [{ ...ok, expectedAt: inHours(24 * 40) }, 'Pick a day within the next month'],
    ] as const) {
      const res = await t.call('POST', '/invites', { ...as(o, 'admin'), body });
      expect([res.status, res.body.code, res.body.message]).toEqual([400, 'validation', message]);
    }
    // A guard cannot host: they must pick a host, and the host must be a host of this organization.
    const guardHosts = await t.call('POST', '/invites', { ...as(o, 'guard'), body: ok });
    expect([guardHosts.status, guardHosts.body.message]).toEqual([400, 'Pick who the visitor is meeting']);
    const notHost = await t.call('POST', '/invites', { ...as(o, 'guard'), body: { ...ok, hostId: o.guard.id } });
    expect(notHost.status).toBe(400);
    const picked = await t.call('POST', '/invites', { ...as(o, 'guard'), body: { ...ok, hostId: o.admin.id } });
    expect([picked.status, picked.body.visit.hostId]).toEqual([201, o.admin.id]);
  });
});

describe('pass list and detail', () => {
  it('lists newest window first, filters by derived status, searches and counts', async () => {
    const o = await freshOrg(t);
    const soon = await invite(as(o, 'admin'), { name: 'Zara Soon', company: 'Nimbus' });
    const later = await invite(as(o, 'admin'), { name: 'Omar Later', expectedAt: inHours(5) });
    await sqlAs('owner', (c) => c.query("update passes set valid_from = now() - interval '12 hours', valid_to = now() - interval '2 hours' where id = $1", [soon.pass.id]));

    const all = await t.call('GET', '/passes', as(o, 'guard'));
    expect(all.body.items.map((p: { id: string }) => p.id)).toEqual([later.pass.id, soon.pass.id]);
    expect(all.body.items[1]).toMatchObject({ status: 'expired', visitorName: 'Zara Soon', company: 'Nimbus', hostName: 'Ayesha Admin', visitStatus: 'expected' });

    const expired = await t.call('GET', '/passes', { ...as(o, 'guard'), query: { status: 'expired' } });
    expect(expired.body.items.map((p: { id: string }) => p.id)).toEqual([soon.pass.id]);
    const search = await t.call('GET', '/passes', { ...as(o, 'guard'), query: { q: 'nimb' } });
    expect(search.body.items.map((p: { id: string }) => p.id)).toEqual([soon.pass.id]);
    const counts = await t.call('GET', '/passes/counts', as(o, 'guard'));
    expect(counts.body).toEqual({ all: 2, active: 1, used: 0, expired: 1, revoked: 0 });
    const page = await t.call('GET', '/passes', { ...as(o, 'guard'), query: { limit: '1' } });
    expect(page.body.nextCursor).not.toBeNull();
    const bad = await t.call('GET', '/passes', { ...as(o, 'guard'), query: { status: 'lost' } });
    expect([bad.status, bad.body.code]).toEqual([400, 'validation']);
  });

  it('shows a detail with site, purpose, channel, issuer and resend channels', async () => {
    const o = await freshOrg(t);
    const withEmail = await invite(as(o, 'staff'), { email: 'g@example.com', purpose: 'Interview', channel: 'email' });
    const d = await t.call('GET', `/passes/${withEmail.pass.id}`, as(o, 'guard'));
    expect(d.body).toMatchObject({
      siteName: 'Front Desk', purpose: 'Interview', deliveredVia: 'email', issuedById: o.staff.id,
      resendChannels: ['whatsapp', 'sms', 'email'], revokedReason: null, revokedByName: null,
    });
    const phoneOnly = await invite(as(o, 'staff'));
    expect((await t.call('GET', `/passes/${phoneOnly.pass.id}`, as(o, 'guard'))).body.resendChannels).toEqual(['whatsapp', 'sms']);
    const missing = await t.call('GET', `/passes/${randomUUID()}`, as(o, 'guard'));
    expect([missing.status, missing.body.code]).toEqual([404, 'not_found']);
    const junk = await t.call('GET', '/passes/not-a-uuid', as(o, 'guard'));
    expect(junk.status).toBe(404);
  });
});

describe('scanning', () => {
  it('walks a pass through check-in, check-out and used', async () => {
    const o = await freshOrg(t);
    const guard = as(o, 'guard');
    const inv = await invite(as(o, 'staff'));
    const scan = () => t.call('POST', '/passes/scan', { ...guard, body: { token: inv.pass.qrToken, siteId: o.siteId } });

    const first = await scan();
    expect(first.body).toMatchObject({ result: 'valid', action: 'check_in', blockedBy: null, pass: { id: inv.pass.id }, visit: { id: inv.visit.id } });
    await t.call('POST', `/visits/${inv.visit.id}/check-in`, { ...guard, body: {} });
    expect((await scan()).body).toMatchObject({ result: 'valid', action: 'check_out' });
    await t.call('POST', `/visits/${inv.visit.id}/check-out`, { ...guard, body: {} });
    expect((await scan()).body).toMatchObject({ result: 'used', action: null });
  });

  it('tells wrong site, too early, expired and unknown apart', async () => {
    const o = await freshOrg(t);
    const guard = as(o, 'guard');
    const scan = (token: string, siteId: string | null = null) => t.call('POST', '/passes/scan', { ...guard, body: { token, siteId } });

    const now = await invite(as(o, 'admin'));
    expect((await scan(now.pass.qrToken, randomUUID())).body.result).toBe('wrong_site');
    // Two hours early still scans as valid (UC-06); later than that is too early.
    expect((await scan((await invite(as(o, 'admin'), { expectedAt: inHours(1.5) })).pass.qrToken)).body.result).toBe('valid');
    expect((await scan((await invite(as(o, 'admin'), { expectedAt: inHours(5) })).pass.qrToken)).body.result).toBe('not_yet_valid');
    await sqlAs('owner', (c) => c.query("update passes set valid_to = now() - interval '1 minute' where id = $1", [now.pass.id]));
    expect((await scan(now.pass.qrToken)).body.result).toBe('expired');

    const unknown = await scan('not.a.token');
    expect(unknown.body).toEqual({ result: 'not_found', pass: null, visit: null, action: null, blockedBy: null });
    // Another organization's pass is not found, even with a valid signature.
    const other = await freshOrg(t);
    const theirs = await invite(as(other, 'admin'));
    expect((await scan(theirs.pass.qrToken)).body.result).toBe('not_found');
  });

  it('looks up a pass number or a one-time code; a used code reads as used', async () => {
    const o = await freshOrg(t);
    const guard = as(o, 'guard');
    const to = phone();
    const inv = await invite(as(o, 'staff'), { phone: to });
    const lookup = (code: string) => t.call('POST', '/passes/lookup-code', { ...guard, body: { code, siteId: null } });

    expect((await lookup(inv.pass.number.toLowerCase())).body).toMatchObject({ result: 'valid', action: 'check_in', pass: { id: inv.pass.id } });
    const code = await codeSentTo(to);
    expect((await lookup(code)).body).toMatchObject({ result: 'valid', action: 'check_in', pass: { id: inv.pass.id } });
    await t.call('POST', `/visits/${inv.visit.id}/check-in`, { ...guard, body: {} });
    expect((await lookup(code)).body).toMatchObject({ result: 'used', action: null });
    // The pass number still finds the visitor, to check out.
    expect((await lookup(inv.pass.number)).body).toMatchObject({ result: 'valid', action: 'check_out' });
    expect((await lookup('000000')).body.result).toBe('not_found');
    expect((await lookup('')).body.result).toBe('not_found');
  });

  it("finds the seeded invite's code, as in the mock", async () => {
    const res = await t.call('POST', '/passes/lookup-code', { token: imran, org: crescent, body: { code: SEED_PASS_CODE, siteId: null } });
    expect(res.body.pass.number).toBe('VP-0472');
    expect(res.body.visit.id).toBe(SEED.visits.sana);
  });

  it('blocks a watchlisted visitor and raises one alert per visit', async () => {
    const inv = await invite({ token: (await t.signIn('hamza.ali')).tokens.accessToken, org: crescent }, { name: 'Kashif M.' });
    const scan = () => t.call('POST', '/passes/scan', { token: imran, org: crescent, body: { token: inv.pass.qrToken, siteId: null } });
    expect((await scan()).body).toMatchObject({ result: 'blocked', blockedBy: 'watchlist', action: null });
    await scan();
    const alerts = await sqlAs('owner', (c) => c.query("select title from alerts where type = 'watchlist' and target_type = 'visit' and target_id = $1", [inv.visit.id]));
    expect(alerts.rows).toEqual([{ title: 'Watchlist match at the gate: Kashif M.' }]);
    const gate = await t.call('GET', '/passes/gate-list', { token: imran, org: crescent });
    expect(gate.body.passes.find((p: { id: string }) => p.id === inv.pass.id).blocked).toBe(true);
  });
});

describe('gate list and keys', () => {
  it('carries token hashes of usable passes, never tokens, and drops revoked and finished ones', async () => {
    const o = await freshOrg(t);
    const guard = as(o, 'guard');
    const keep = await invite(as(o, 'admin'));
    const revoked = await invite(as(o, 'admin'));
    const left = await invite(as(o, 'admin'));
    await t.call('POST', `/passes/${revoked.pass.id}/revoke`, { ...guard, body: { reason: 'Not needed' } });
    await t.call('POST', `/visits/${left.visit.id}/check-in`, { ...guard, body: {} });
    await t.call('POST', `/visits/${left.visit.id}/check-out`, { ...guard, body: {} });

    const gate = await t.call('GET', '/passes/gate-list', guard);
    expect(gate.body.passes.map((p: { id: string }) => p.id)).toEqual([keep.pass.id]);
    const { createHash } = await import('node:crypto');
    expect(gate.body.passes[0].tokenHash).toBe(createHash('sha256').update(keep.pass.qrToken).digest('hex'));
    expect(JSON.stringify(gate.body)).not.toContain(keep.pass.qrToken);
    expect(gate.body.passes[0]).toMatchObject({ visitStatus: 'expected', status: 'active', blocked: false });
  });

  it('publishes a key before the first pass, and every key by kid after a rotation', async () => {
    const o = await freshOrg(t);
    const before = await t.call('GET', '/passes/keys', as(o, 'staff'));
    expect(before.body.keys).toEqual([{ kid: expect.any(String), alg: 'EdDSA', publicKey: expect.any(String), createdAt: expect.any(String), retiredAt: null }]);
    const old = await invite(as(o, 'admin'));
    // Rotate: retire the live key; the next pass is signed with a new one.
    await sqlAs('owner', (c) => c.query("update org_keys set retired_at = now() where org_id = $1 and purpose = 'pass_signing'", [o.orgId]));
    const fresh = await invite(as(o, 'admin'));
    const after = await t.call('GET', '/passes/keys', as(o, 'staff'));
    expect(after.body.keys).toHaveLength(2);
    const byKid = new Map(after.body.keys.map((k: { kid: string; publicKey: string }) => [k.kid, k.publicKey]));
    for (const p of [old.pass, fresh.pass]) {
      const kid = JSON.parse(Buffer.from(p.qrToken.split('.')[0]!, 'base64url').toString()).kid as string;
      expect(verifyQr(p.qrToken, byKid.get(kid) as string)?.pass).toBe(p.id);
    }
    expect(after.body.keys[0].retiredAt).not.toBeNull();
  });
});

describe('revoke and resend', () => {
  it('revokes with a reason and an audit entry; staff only their own passes', async () => {
    const o = await freshOrg(t);
    const mine = await invite(as(o, 'staff'));
    const admins = await invite(as(o, 'admin'));
    const notOwn = await t.call('POST', `/passes/${admins.pass.id}/revoke`, { ...as(o, 'staff'), body: { reason: 'Mine now' } });
    expect([notOwn.status, notOwn.body.code]).toEqual([403, 'forbidden']);
    const short = await t.call('POST', `/passes/${mine.pass.id}/revoke`, { ...as(o, 'staff'), body: { reason: ' x ' } });
    expect([short.status, short.body.message]).toEqual([400, 'Write why the pass is revoked']);

    const ok = await t.call('POST', `/passes/${mine.pass.id}/revoke`, { ...as(o, 'staff'), body: { reason: 'Meeting cancelled' } });
    expect(ok.body).toMatchObject({ status: 'revoked', revokedReason: 'Meeting cancelled', revokedByName: 'Saad Staff', resendChannels: [] });
    const again = await t.call('POST', `/passes/${mine.pass.id}/revoke`, { ...as(o, 'admin'), body: { reason: 'Again' } });
    expect([again.status, again.body.code]).toEqual([409, 'conflict']);

    // The gate: scans blocked, a queued check-in refused.
    const scan = await t.call('POST', '/passes/scan', { ...as(o, 'guard'), body: { token: mine.pass.qrToken, siteId: null } });
    expect(scan.body).toMatchObject({ result: 'blocked', blockedBy: 'revoked' });
    const checkIn = await t.call('POST', `/visits/${mine.visit.id}/check-in`, { ...as(o, 'guard'), body: {} });
    expect([checkIn.status, checkIn.body.code]).toEqual([409, 'pass_revoked']);

    const audit = await sqlAs('owner', (c) => c.query("select summary from audit_log where org_id = $1 and action = 'pass.revoke'", [o.orgId]));
    expect(audit.rows).toEqual([{ summary: `Saad revoked pass ${mine.pass.number} of ${mine.visit.visitor.name}: Meeting cancelled` }]);
  });

  it('resends by another channel with a new code; the old code stops working', async () => {
    const o = await freshOrg(t);
    const to = phone();
    const inv = await invite(as(o, 'staff'), { phone: to });
    const oldCode = await codeSentTo(to);
    const res = await t.call('POST', `/passes/${inv.pass.id}/resend`, { ...as(o, 'guard'), body: { channel: 'whatsapp' } });
    expect(res.body).toMatchObject({ deliveredVia: 'whatsapp', pass: { id: inv.pass.id, deliveredVia: 'whatsapp' } });
    const newCode = await codeSentTo(to);
    const lookup = (code: string) => t.call('POST', '/passes/lookup-code', { ...as(o, 'guard'), body: { code, siteId: null } });
    if (newCode !== oldCode) expect((await lookup(oldCode)).body.result).toBe('not_found');
    expect((await lookup(newCode)).body).toMatchObject({ result: 'valid', pass: { id: inv.pass.id } });

    const email = await t.call('POST', `/passes/${inv.pass.id}/resend`, { ...as(o, 'guard'), body: { channel: 'email' } });
    expect([email.status, email.body.message]).toEqual([400, 'There is no email address for this visitor']);
    const fax = await t.call('POST', `/passes/${inv.pass.id}/resend`, { ...as(o, 'guard'), body: { channel: 'fax' } });
    expect(fax.status).toBe(400);
    // On site the visitor keeps the pass to leave, so it can still be sent; after check-out it cannot.
    await t.call('POST', `/visits/${inv.visit.id}/check-in`, { ...as(o, 'guard'), body: {} });
    await t.call('POST', `/visits/${inv.visit.id}/check-out`, { ...as(o, 'guard'), body: {} });
    const used = await t.call('POST', `/passes/${inv.pass.id}/resend`, { ...as(o, 'guard'), body: { channel: 'sms' } });
    expect([used.status, used.body.code]).toEqual([409, 'conflict']);
    const audit = await sqlAs('owner', (c) => c.query("select summary from audit_log where org_id = $1 and action = 'pass.resend'", [o.orgId]));
    expect(audit.rows).toEqual([{ summary: `Ghulam resent pass ${inv.pass.number} to ${inv.visit.visitor.name} by WhatsApp` }]);
  });
});

describe('isolation between organizations', () => {
  it('another organization cannot read, revoke, resend or count a pass', async () => {
    const o = await freshOrg(t);
    const inv = await invite(as(o, 'admin'));
    const other = await freshOrg(t);
    for (const [method, path, body] of [
      ['GET', `/passes/${inv.pass.id}`, undefined],
      ['POST', `/passes/${inv.pass.id}/revoke`, { reason: 'Not yours' }],
      ['POST', `/passes/${inv.pass.id}/resend`, { channel: 'sms' }],
    ] as const) {
      const res = await t.call(method, path, { ...as(other, 'admin'), body });
      expect([res.status, res.body.code]).toEqual([404, 'not_found']);
    }
    expect((await t.call('GET', '/passes/counts', as(other, 'admin'))).body.all).toBe(0);
    expect((await t.call('GET', '/passes/gate-list', as(other, 'guard'))).body.passes).toEqual([]);
    const lookup = await t.call('POST', '/passes/lookup-code', { ...as(other, 'guard'), body: { code: inv.pass.number, siteId: null } });
    expect(lookup.body.result).toBe('not_found');
  });

  it('row-level security: no cross-organization pass reads or writes in SQL', async () => {
    const o = await freshOrg(t);
    const inv = await invite(as(o, 'admin'));
    const other = await freshOrg(t);
    await asTenant({ userId: other.admin.id, orgId: other.orgId }, async (c) => {
      expect((await c.query('select id from passes where id = $1', [inv.pass.id])).rows).toEqual([]);
      const upd = await c.query("update passes set status = 'revoked' where id = $1", [inv.pass.id]);
      expect(upd.rowCount).toBe(0);
    });
    const still = await sqlAs('owner', (c) => c.query('select status from passes where id = $1', [inv.pass.id]));
    expect(still.rows[0].status).toBe('active');
  });
});

describe('PHONE_MESSAGES=device (the staff member\'s phone sends WhatsApp and SMS)', () => {
  let d: TestApp;
  beforeAll(async () => {
    d = await startApp({ PHONE_MESSAGES: 'device' });
  });
  afterAll(() => d.close());

  it('answers with the message instead of queuing it; email still goes out', async () => {
    const o = await freshOrg(d);
    const who = as(o, 'admin');
    const to = '+92 300 7654321';
    const base = { name: 'Device Guest', phone: to, purpose: 'Meeting', expectedAt: inHours(1) };

    const wa = await d.call('POST', '/invites', { ...who, body: { ...base, channel: 'whatsapp' } });
    expect(wa.status).toBe(201);
    expect(wa.body.deliveredVia).toBe('whatsapp');
    expect(wa.body.share).toMatchObject({ channel: 'whatsapp', phone: '+923007654321' });
    // The branded WhatsApp form: header, *bold* labels, the pass number and the gate code.
    expect(wa.body.share.text).toMatch(/^\*VisitorPro\* \| /);
    expect(wa.body.share.text).toContain(`*Pass:* ${wa.body.pass.number}`);
    expect(wa.body.share.text).toMatch(/\*Gate code:\* \d{6}/);
    // No WhatsApp-to-SMS guess on a number ending 0000: the phone decides how it goes.
    const zero = await d.call('POST', '/invites', { ...who, body: { ...base, phone: '+92 300 1230000', channel: 'whatsapp' } });
    expect([zero.body.deliveredVia, zero.body.share.channel]).toEqual(['whatsapp', 'whatsapp']);

    const mail = await d.call('POST', '/invites', { ...who, body: { ...base, email: 'device-guest@example.com', channel: 'email' } });
    expect(mail.body.share).toBeNull();
    await d.drain();
    expect(d.messages().some((m) => m.to === 'device-guest@example.com')).toBe(true);
    expect(d.messages().some((m) => m.to.replace(/\s/g, '') === '+923007654321')).toBe(false);
    const queued = await sqlAs('owner', (c) => c.query("select 1 from outbox where org_id = $1 and kind = 'message' and channel <> 'email'", [o.orgId]));
    expect(queued.rows).toEqual([]);

    // A resend by SMS: a new code in the answer, and the pass records SMS.
    const re = await d.call('POST', `/passes/${wa.body.pass.id}/resend`, { ...who, body: { channel: 'sms' } });
    expect(re.status).toBe(200);
    expect(re.body).toMatchObject({ deliveredVia: 'sms', pass: { deliveredVia: 'sms' }, share: { channel: 'sms', phone: '+923007654321' } });
    expect(/code:?\*? (\d{6})/.exec(re.body.share.text)![1]).not.toBe(/code:?\*? (\d{6})/.exec(wa.body.share.text)![1]);
  });
});
