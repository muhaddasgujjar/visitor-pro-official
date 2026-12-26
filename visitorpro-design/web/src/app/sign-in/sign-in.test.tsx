import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createSession } from '~/lib/session';
import { MOCK_PASSWORD, resetMockApi, testDeps } from '~/test/harness';
import { nav, navigationMock } from '~/test/navigation';
import { renderWith } from '~/test/render';

import SignInPage from './page';

vi.mock('next/navigation', () => navigationMock());

beforeEach(() => {
  resetMockApi();
  nav.replace.mockReset();
  nav.search = new URLSearchParams();
});

async function signedOutSession() {
  const session = createSession(testDeps());
  await session.bootstrap();
  return session;
}

it('shows the reason when sign-in fails, then signs in and goes back where the person was', async () => {
  nav.search = new URLSearchParams({ next: '/visitors' });
  const session = await signedOutSession();
  renderWith(session, <SignInPage />);
  const user = userEvent.setup();

  await user.click(await screen.findByRole('button', { name: 'Sign in' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Enter your username and password.');

  await user.type(screen.getByLabelText('Username'), 'sara.qureshi');
  await user.type(screen.getByLabelText('Password'), 'wrong');
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Wrong username or password.');

  await user.clear(screen.getByLabelText('Password'));
  await user.type(screen.getByLabelText('Password'), MOCK_PASSWORD);
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/visitors'));
  expect(session.store.getState().status).toBe('signedIn');
});

it('never sends the person to another site after signing in', async () => {
  nav.search = new URLSearchParams({ next: '//evil.example' });
  const session = await signedOutSession();
  await session.signIn('sara.qureshi', MOCK_PASSWORD);
  renderWith(session, <SignInPage />);
  await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/'));
});

it('says why the last session ended', async () => {
  const session = await signedOutSession();
  session.store.setState({ endedBecause: 'member_disabled' });
  renderWith(session, <SignInPage />);
  expect(await screen.findByText(/access to that organization was turned off/)).toBeInTheDocument();
});

it('asks for the username before Forgot password, then takes it along', async () => {
  nav.push.mockReset();
  const session = await signedOutSession();
  renderWith(session, <SignInPage />);
  const user = userEvent.setup();

  await user.click(await screen.findByRole('button', { name: 'Forgot password?' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Enter your username (or your email) first');
  expect(nav.push).not.toHaveBeenCalled();

  await user.type(screen.getByLabelText('Username'), ' sara.qureshi ');
  await user.click(screen.getByRole('button', { name: 'Forgot password?' }));
  expect(nav.push).toHaveBeenCalledWith('/forgot-password?username=sara.qureshi');
});
