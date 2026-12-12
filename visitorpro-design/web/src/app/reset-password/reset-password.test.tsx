import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createSession } from '~/lib/session';
import { resetMockApi, testDeps } from '~/test/harness';
import { nav, navigationMock } from '~/test/navigation';
import { renderWith } from '~/test/render';

import ResetPasswordPage from './page';

vi.mock('next/navigation', () => navigationMock());

beforeEach(() => {
  resetMockApi();
  nav.search = new URLSearchParams();
});

async function signedOutSession() {
  const session = createSession(testDeps());
  await session.bootstrap();
  return session;
}

it('says the link is incomplete without a token', async () => {
  renderWith(await signedOutSession(), <ResetPasswordPage />);
  expect(await screen.findByRole('alert')).toHaveTextContent('This link is not complete');
});

it('checks the new password, then reports what the server says about the link', async () => {
  nav.search = new URLSearchParams({ token: `reset_${'a'.repeat(20)}` });
  renderWith(await signedOutSession(), <ResetPasswordPage />);
  const user = userEvent.setup();

  await user.type(await screen.findByLabelText('New password'), 'short');
  await user.click(screen.getByRole('button', { name: 'Save new password' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Use at least 8 characters.');

  await user.clear(screen.getByLabelText('New password'));
  await user.type(screen.getByLabelText('New password'), 'new-secret-9');
  await user.type(screen.getByLabelText('Repeat new password'), 'new-secret-8');
  await user.click(screen.getByRole('button', { name: 'Save new password' }));
  expect(screen.getByRole('alert')).toHaveTextContent('The passwords do not match.');

  await user.clear(screen.getByLabelText('Repeat new password'));
  await user.type(screen.getByLabelText('Repeat new password'), 'new-secret-9');
  await user.click(screen.getByRole('button', { name: 'Save new password' }));
  // An unknown token: the mock server answers like the real one.
  expect(await screen.findByRole('alert')).toHaveTextContent(/expired or was already used/);
});
