import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createSession } from '~/lib/session';
import { apiFetch, resetMockApi, signedIn, testDeps } from '~/test/harness';
import { nav, navigationMock } from '~/test/navigation';
import { renderWith } from '~/test/render';

import SignInPage from '../page';

import GoogleCallbackPage from './page';

vi.mock('next/navigation', () => navigationMock());

/** An ID token as Google would send it, for this nonce; the API below stands in for the real check. */
const tokenWith = (nonce: string) => `h.${Buffer.from(JSON.stringify({ nonce })).toString('base64url')}.s`;

/** The mock API knows Google tokens as "mock-google:<email>". */
function apiKnows(email: string) {
  const calls: string[] = [];
  vi.stubGlobal('fetch', (async (input, init) => {
    const url = String(input);
    if (!url.endsWith('/google')) return apiFetch(url, init);
    calls.push(new URL(url).pathname);
    return apiFetch(url, { ...init, body: JSON.stringify({ idToken: `mock-google:${email}` }) });
  }) as typeof fetch);
  return calls;
}

let left = '';
const deps = { leave: (url: string) => void (left = url) };

beforeEach(() => {
  resetMockApi();
  vi.stubEnv('NEXT_PUBLIC_GOOGLE_CLIENT_ID', 'console.apps.googleusercontent.com');
  nav.replace.mockReset();
  nav.search = new URLSearchParams();
  window.sessionStorage.clear();
  left = '';
});
afterEach(() => {
  vi.unstubAllEnvs();
  window.location.hash = '';
});

async function signedOut() {
  const session = createSession(testDeps(deps));
  await session.bootstrap();
  return session;
}

it('shows no Google button until a client id is set', async () => {
  vi.stubEnv('NEXT_PUBLIC_GOOGLE_CLIENT_ID', '');
  const session = await signedOut();
  renderWith(session, <SignInPage />);
  expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Continue with Google' })).not.toBeInTheDocument();
  await expect(session.startGoogle('signIn')).rejects.toThrow();
});

it('goes to Google and, back from it, signs in and opens the page the person wanted', async () => {
  nav.search = new URLSearchParams({ next: '/visitors' });
  const calls = apiKnows('new.person@example.com');
  const session = await signedOut();
  const { unmount } = renderWith(session, <SignInPage />);
  await userEvent.setup().click(await screen.findByRole('button', { name: 'Continue with Google' }));
  await waitFor(() => expect(left).not.toBe(''));
  const url = new URL(left);
  expect(url.origin).toBe('https://accounts.google.com');
  expect(url.searchParams.get('redirect_uri')).toMatch(/\/sign-in\/google$/);
  expect(url.searchParams.get('response_type')).toBe('id_token');
  unmount();

  window.location.hash = new URLSearchParams({ id_token: tokenWith(url.searchParams.get('nonce')!), state: url.searchParams.get('state')! }).toString();
  renderWith(session, <GoogleCallbackPage />);
  await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/visitors'));
  expect(session.store.getState().status).toBe('signedIn');
  expect(calls).toHaveLength(1);
  // The token does not stay in the address bar or the history.
  expect(window.location.hash).toBe('');
});

it('refuses a token made for another browser, a wrong state and a second use, without asking the API', async () => {
  const calls = apiKnows('new.person@example.com');
  const session = await signedOut();
  const start = async () => {
    await session.startGoogle('signIn');
    const q = new URL(left).searchParams;
    return { state: q.get('state')!, nonce: q.get('nonce')! };
  };
  const a = await start();
  await expect(session.finishGoogle(tokenWith('stolen'), a.state)).rejects.toMatchObject({ code: 'invalid_google_token' });
  await expect(session.finishGoogle(tokenWith(a.nonce), a.state)).rejects.toMatchObject({ code: 'invalid_google_token' });
  const b = await start();
  await expect(session.finishGoogle(tokenWith(b.nonce), 'other')).rejects.toMatchObject({ code: 'invalid_google_token' });
  expect(calls).toHaveLength(0);
});

it('connects Google to the signed-in account, and says so when the person closed Google', async () => {
  const calls = apiKnows('sara@example.com');
  const session = await signedIn('sara.qureshi', deps);
  await session.startGoogle('connect');
  const q = new URL(left).searchParams;
  window.location.hash = new URLSearchParams({ id_token: tokenWith(q.get('nonce')!), state: q.get('state')! }).toString();
  const { unmount } = renderWith(session, <GoogleCallbackPage />);
  expect(await screen.findByRole('heading', { name: 'Google connected' })).toBeInTheDocument();
  expect(calls[0]).toMatch(/\/me\/google$/);
  unmount();

  window.location.hash = 'error=access_denied';
  renderWith(session, <GoogleCallbackPage />);
  expect(await screen.findByText(/closed Google before finishing/)).toBeInTheDocument();
});
