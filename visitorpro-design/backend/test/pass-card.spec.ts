/** The pass card: the QR page that WhatsApp and SMS pass messages link to, and sending a walk-in's pass. */
import { randomUUID } from 'node:crypto';

import { passCardToken, readPassCardToken } from '../src/passes/pass-card';
import { freshOrg, type FreshOrg, type TestApp, startApp } from './helpers';

const BASE = 'http://api.test/v1';
let t: TestApp;
beforeAll(async () => {
  t = await startApp({ PUBLIC_API_URL: BASE });
});
afterAll(() => t.close());

const secret = () => process.env.JWT_SECRET!;
const phone = () => `+92 300 ${Math.floor(1000000 + Math.random() * 8999999)}`;
const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

async function invite(o: FreshOrg, to = phone()) {
  const res = await t.call('POST', '/invites', {
    token: o.staff.token, org: o.orgId,
    body: { name: `Guest ${randomUUID().slice(0, 8)}`, phone: to, purpose: 'Meeting', expectedAt: inHours(0.5), channel: 'sms' },
  });
  expect(res.status).toBe(201);
  return res.body as { visit: { id: string }; pass: { id: string; number: string } };
}

async function lastTextTo(to: string): Promise<string> {
  await t.drain();
  return [...t.messages()].reverse().find((m) => m.to === to)?.text ?? '';
}

const cardPath = (text: string) => new URL(/QR pass:\*? (\S+)/.exec(text)![1]!).pathname.replace(/^\/v1/, '');

describe('card tokens', () => {
  it('round-trips and refuses tampering', () => {
    const org = randomUUID();
    const pass = randomUUID();
    const token = passCardToken('secret-a'.padEnd(32, 'x'), org, pass);
    expect(token).toMatch(/^[A-Za-z0-9_-]{59}$/);
    expect(readPassCardToken('secret-a'.padEnd(32, 'x'), token)).toEqual({ orgId: org, passId: pass });
    expect(readPassCardToken('secret-b'.padEnd(32, 'x'), token)).toBeNull();
    const flipped = token.slice(0, 10) + (token[10] === 'A' ? 'B' : 'A') + token.slice(11);
    expect(readPassCardToken('secret-a'.padEnd(32, 'x'), flipped)).toBeNull();
    expect(readPassCardToken('secret-a'.padEnd(32, 'x'), 'short')).toBeNull();
  });
});

describe('the card page', () => {
  it('an SMS invite links to a page with the QR, which stops working once the pass is used', async () => {
    const o = await freshOrg(t);
    const to = phone();
    const inv = await invite(o, to);
    const text = await lastTextTo(to);
    expect(text).toContain(`QR pass: ${BASE}/p/`);
    expect(text).not.toContain('eyJ'); // the signed QR token never goes in the link

    const page = await t.call('GET', cardPath(text));
    expect(page.status).toBe(200);
    expect(page.headers['content-type']).toContain('text/html');
    expect(page.text).toContain(inv.pass.number);
    expect(page.text).toContain('og:image');
    const qr = await t.call('GET', `${cardPath(text)}/qr.png`);
    expect([qr.status, qr.headers['content-type']]).toEqual([200, 'image/png']);

    // An invite's pass is used up at check-in.
    await t.call('POST', `/visits/${inv.visit.id}/check-in`, { token: o.guard.token, org: o.orgId, body: {} });
    const gone = await t.call('GET', cardPath(text));
    expect(gone.status).toBe(200);
    expect(gone.text).toContain('no longer valid');
    expect(gone.text).not.toContain(inv.pass.number);
    expect((await t.call('GET', `${cardPath(text)}/qr.png`)).status).toBe(404);
  });

  it('answers 404 for a token this server did not sign, or a pass of another organization', async () => {
    expect((await t.call('GET', `/p/${passCardToken('not-the-server-secret-0123456789abcdef', randomUUID(), randomUUID())}`)).status).toBe(404);
    expect((await t.call('GET', '/p/nonsense')).status).toBe(404);
    const o = await freshOrg(t);
    const other = await freshOrg(t);
    const inv = await invite(o);
    // Signed, but naming the pass under another organization: row-level security finds nothing.
    expect((await t.call('GET', `/p/${passCardToken(secret(), other.orgId, inv.pass.id)}`)).status).toBe(404);
  });
});

describe('sending a walk-in pass', () => {
  it('sends the pass of a visitor on site by WhatsApp or SMS, with the card link', async () => {
    const o = await freshOrg(t);
    await t.call('PATCH', '/settings', { token: o.admin.token, org: o.orgId, body: { requireIdScan: false } });
    const to = phone();
    const walk = await t.call('POST', '/visits', {
      token: o.guard.token, org: o.orgId,
      body: { visitor: { name: 'Walk In', phone: to }, purpose: 'Delivery', consent: true, consentVersion: 'v1' },
    });
    expect(walk.status).toBe(201);
    const passId = walk.body.pass.id as string;
    expect((await t.call('GET', `/passes/${passId}`, { token: o.guard.token, org: o.orgId })).body.resendChannels).toEqual(['whatsapp', 'sms']);

    const sent = await t.call('POST', `/passes/${passId}/resend`, { token: o.guard.token, org: o.orgId, body: { channel: 'sms' } });
    expect(sent.body).toMatchObject({ deliveredVia: 'sms' });
    const text = await lastTextTo(to);
    expect(text).toMatch(/Gate code:\*? \d{6}/);
    expect((await t.call('GET', cardPath(text))).text).toContain(walk.body.pass.number);
    // A walk-in keeps the pass while on site; it closes at check-out.
    await t.call('POST', `/visits/${walk.body.visit.id}/check-out`, { token: o.guard.token, org: o.orgId, body: {} });
    expect((await t.call('GET', cardPath(text))).text).toContain('no longer valid');
  });
});
