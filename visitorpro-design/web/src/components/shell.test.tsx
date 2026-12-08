import { screen } from '@testing-library/react';

import { resetMockApi, signedIn } from '~/test/harness';
import { navigationMock } from '~/test/navigation';
import { renderWith } from '~/test/render';

import { Shell } from './shell';

vi.mock('next/navigation', () => navigationMock());

beforeEach(() => resetMockApi());

it('shows staff only the pages their role allows, and blocks the rest', async () => {
  const session = await signedIn('hamza.ali');
  renderWith(
    session,
    <Shell title="Team" needs="members.manage">
      <p>secret team page</p>
    </Shell>,
  );
  const nav = screen.getByRole('navigation', { name: 'Main' });
  expect(nav).toHaveTextContent('Equipment passes');
  expect(nav).not.toHaveTextContent('Team');
  expect(nav).not.toHaveTextContent('Watchlist');
  expect(screen.queryByText('secret team page')).not.toBeInTheDocument();
  expect(screen.getByText(/cannot open this page/)).toBeInTheDocument();
});

it('gives admins Team and Watchlist', async () => {
  const session = await signedIn('sara.qureshi');
  renderWith(
    session,
    <Shell title="Team" needs="members.manage">
      <p>team page</p>
    </Shell>,
  );
  const nav = screen.getByRole('navigation', { name: 'Main' });
  expect(nav).toHaveTextContent('Team');
  expect(nav).toHaveTextContent('Watchlist');
  expect(screen.getByText('team page')).toBeInTheDocument();
});
