import { expect, type Page } from '@playwright/test';

/** The API the console under test talks to. */
export const API = process.env.E2E_API_URL ?? 'http://localhost:3000/v1';
/** The seed accounts' password (backend/scripts/seed.ts SEED_PASSWORD): a local test value only. */
export const PASSWORD = process.env.E2E_PASSWORD ?? 'visitorpro';
export const ADMIN = 'sara.qureshi';
/** A guard in Crescent only. (imran.shah is a guard in Crescent but an admin in Lakeview.) */
export const GUARD = 'kamran.butt';
export const MIXED = 'imran.shah';
export const ORG = 'Crescent Tech Park';

export async function signIn(page: Page, username: string) {
  await page.goto('/sign-in');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  // Signed in once the console has left the sign-in page (the session cookie is set by then).
  await page.waitForURL((u) => !u.pathname.startsWith('/sign-in'));
}

type Org = { id: string; name: string; siteId: string | null };

/** A signed-in API caller, to arrange data a test needs without depending on the seed's state. */
export async function apiAs(username: string, orgName = ORG) {
  const login = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({ username, password: PASSWORD }),
  });
  expect(login.status, 'sign-in for test data').toBe(200);
  const token = ((await login.json()) as { tokens: { accessToken: string } }).tokens.accessToken;
  const auth = { Authorization: `Bearer ${token}` };
  const orgs = (await (await fetch(`${API}/orgs/mine`, { headers: auth })).json()) as Org[];
  const org = orgs.find((o) => o.name === orgName);
  if (!org) throw new Error(`${username} is not a member of ${orgName}`);
  const call = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    const res = await fetch(`${API}${path}`, {
      method,
      headers: { ...auth, 'X-Org-Id': org.id, 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
    return (await res.json()) as T;
  };
  return { org, call };
}

/**
 * A visitor expected in a few minutes, with a name no other run uses. WhatsApp only: in development
 * the API leaves WhatsApp to the staff member's phone, while email may be live and reach a real inbox.
 */
export async function inviteVisitor(username = ADMIN) {
  const { call } = await apiAs(username);
  const tag = Math.random().toString(36).slice(2, 7);
  const name = `E2E Visitor ${tag.toUpperCase()}`;
  const hosts = await call<{ id: string }[]>('GET', '/hosts');
  const res = await call<{ visit: { id: string }; pass: { number: string } }>('POST', '/invites', {
    name,
    phone: `+92300${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`,
    company: 'E2E Testing Ltd',
    purpose: 'Meeting',
    expectedAt: new Date(Date.now() + 10 * 60_000).toISOString(),
    channel: 'whatsapp',
    hostId: hosts[0]?.id,
  });
  return { name, visitId: res.visit.id, passNumber: res.pass.number };
}

/** After a test, even a failed one: a visitor it made is not left expected or on site. */
export async function settleVisit(visitId: string, username = ADMIN) {
  const { call } = await apiAs(username);
  const v = await call<{ status: string }>('GET', `/visits/${visitId}`);
  if (v.status === 'expected') await call('POST', `/visits/${visitId}/check-in`, {});
  if (v.status !== 'left') await call('POST', `/visits/${visitId}/check-out`, {});
}
