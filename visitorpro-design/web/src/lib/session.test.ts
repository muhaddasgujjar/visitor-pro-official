// @vitest-environment node
import { NextRequest } from 'next/server';

import { ApiError } from '@/api/errors';
import { MOCK_PASSWORD } from '@/mocks/db';

import * as sessionRoute from '~/app/api/session/route';
import { jar } from '~/test/cookie-jar';
import { resetMockApi, sessionFetch, signedIn, testDeps } from '~/test/harness';

import { createSession } from './session';

beforeEach(() => resetMockApi());

describe('signing in', () => {
  it('keeps the refresh token in an httpOnly cookie and only the access token in the page', async () => {
    const session = await signedIn('sara.qureshi');
    const s = session.store.getState();
    expect(s.status).toBe('signedIn');
    expect(s.user?.username).toBe('sara.qureshi');
    expect(s.orgs.length).toBe(2);
    expect(s.accessToken).toBeTruthy();
    expect(JSON.stringify(s)).not.toContain(jar.get('vp_session')!.value);
    expect(jar.get('vp_session')!.options).toMatchObject({ httpOnly: true, sameSite: 'strict', path: '/api/session', maxAge: 30 * 86_400 });
  });

  it('passes on the API error and stays signed out', async () => {
    const session = createSession(testDeps());
    await session.bootstrap();
    const wrong = session.signIn('sara.qureshi', 'nope');
    await expect(wrong).rejects.toBeInstanceOf(ApiError);
    await expect(wrong).rejects.toMatchObject({ code: 'unauthorized' });
    expect(session.store.getState().status).toBe('signedOut');
    expect(jar.has('vp_session')).toBe(false);
    await expect(session.signIn('zoya.rehman', MOCK_PASSWORD)).rejects.toMatchObject({ code: 'member_disabled' });
  });

  it('opens the first organization the person may use the console in', async () => {
    // Imran is a guard at Crescent and an admin at Lakeview.
    const session = await signedIn('imran.shah');
    const { orgs, orgId } = session.store.getState();
    expect(orgs.find((o) => o.id === orgId)?.role).toBe('admin');
  });

  it('remembers the chosen organization', async () => {
    const deps = testDeps();
    const first = createSession(deps);
    await first.signIn('sara.qureshi', MOCK_PASSWORD);
    const other = first.store.getState().orgs.find((o) => o.id !== first.store.getState().orgId)!;
    first.selectOrg(other.id);
    first.selectOrg('not-mine');
    expect(first.store.getState().orgId).toBe(other.id);
    const reload = createSession(deps);
    await reload.bootstrap();
    expect(reload.store.getState().orgId).toBe(other.id);
  });
});

describe('the session across reloads', () => {
  it('resumes from the cookie on page load and rotates it', async () => {
    const before = (await signedIn('hamza.ali')) && jar.get('vp_session')!.value;
    const reload = createSession(testDeps());
    await reload.bootstrap();
    expect(reload.store.getState()).toMatchObject({ status: 'signedIn', user: { username: 'hamza.ali' } });
    expect(jar.get('vp_session')!.value).not.toBe(before);
  });

  it('is signed out on load without a cookie', async () => {
    const session = createSession(testDeps());
    await session.bootstrap();
    expect(session.store.getState()).toMatchObject({ status: 'signedOut', endedBecause: null });
  });

  it('runs one refresh at a time, however many calls ask for it', async () => {
    const calls: string[] = [];
    const session = await signedIn('sara.qureshi', {
      sessionFetch: (u, i) => {
        calls.push(String(u));
        return sessionFetch(u, i);
      },
    });
    calls.length = 0;
    const results = await Promise.all([session.refresh(), session.refresh(), session.refresh()]);
    expect(results).toEqual([true, true, true]);
    expect(calls).toEqual(['/api/session/refresh']);
  });

  it('gets a new access token when the API refuses the old one, then retries the call', async () => {
    const session = await signedIn('sara.qureshi');
    session.store.setState({ accessToken: 'expired' });
    const summary = await session.api.visits.summary();
    expect(typeof summary.onSite).toBe('number');
    expect(session.store.getState().accessToken).not.toBe('expired');
  });

  it('ends the session with the reason when an admin turns the member off', async () => {
    // One cookie jar in these tests: Hamza signs in last, so the cookie is his (as in his own browser).
    const sara = await signedIn('sara.qureshi');
    const hamza = await signedIn('hamza.ali');
    sara.selectOrg(hamza.store.getState().orgId!);
    await sara.api.members.update(hamza.store.getState().user!.id, { active: false });
    await expect(hamza.api.visits.summary()).rejects.toBeInstanceOf(ApiError);
    await vi.waitFor(() => expect(hamza.store.getState()).toMatchObject({ status: 'signedOut', endedBecause: 'member_disabled' }));
  });

  it('signs out everywhere: the cookie goes and a reload is signed out', async () => {
    const session = await signedIn('sara.qureshi');
    await session.signOut();
    expect(session.store.getState()).toMatchObject({ status: 'signedOut', accessToken: null, user: null, orgs: [] });
    expect(jar.has('vp_session')).toBe(false);
    const reload = createSession(testDeps());
    await reload.bootstrap();
    expect(reload.store.getState().status).toBe('signedOut');
  });
});

describe('the session routes', () => {
  const login = (headers: Record<string, string>) =>
    sessionRoute.POST(
      new NextRequest('http://localhost:3001/api/session', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...headers },
        body: JSON.stringify({ username: 'sara.qureshi', password: MOCK_PASSWORD }),
      }),
    );

  it('refuse requests from other sites', async () => {
    expect((await login({})).status).toBe(403);
    expect((await login({ 'x-visitorpro': '1', 'sec-fetch-site': 'cross-site' })).status).toBe(403);
    expect(jar.has('vp_session')).toBe(false);
    const ok = await login({ 'x-visitorpro': '1', 'sec-fetch-site': 'same-origin' });
    expect(ok.status).toBe(200);
    const body = (await ok.json()) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(['accessToken', 'expiresIn', 'user']);
  });

  it('answer a bad body with a validation error', async () => {
    const res = await sessionRoute.POST(
      new NextRequest('http://localhost:3001/api/session', { method: 'POST', headers: { 'x-visitorpro': '1' }, body: 'not json' }),
    );
    expect(res.status).toBe(400);
  });
});
