import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createSession } from '~/lib/session';
import { resetMockApi, signedIn, testDeps } from '~/test/harness';
import { nav, navigationMock } from '~/test/navigation';
import { renderWith } from '~/test/render';

import { ConsoleGate } from './console-gate';

vi.mock('next/navigation', () => navigationMock());

beforeEach(() => {
  resetMockApi();
  nav.replace.mockReset();
  nav.path = '/';
});

it('sends a signed-out visitor to sign in, remembering the page', async () => {
  nav.path = '/visitors';
  const session = createSession(testDeps());
  await session.bootstrap();
  renderWith(session, <ConsoleGate>secret</ConsoleGate>);
  await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/sign-in?next=%2Fvisitors'));
  expect(screen.queryByText('secret')).not.toBeInTheDocument();
});

it('keeps a guard out and offers the organizations where they may use the console', async () => {
  const session = await signedIn('imran.shah');
  const crescent = session.store.getState().orgs.find((o) => o.role === 'guard')!;
  session.selectOrg(crescent.id);
  renderWith(session, <ConsoleGate>secret</ConsoleGate>);
  expect(await screen.findByRole('heading', { name: 'Use the VisitorPro app at the gate' })).toBeInTheDocument();
  expect(screen.queryByText('secret')).not.toBeInTheDocument();
  await userEvent.setup().click(screen.getByRole('button', { name: 'Lakeview Hotel' }));
  expect(await screen.findByText('secret')).toBeInTheDocument();
});

it('lets admins and staff in', async () => {
  const session = await signedIn('hamza.ali');
  renderWith(session, <ConsoleGate>secret</ConsoleGate>);
  expect(await screen.findByText('secret')).toBeInTheDocument();
});
