import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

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
  expect(screen.getByRole('link', { name: 'Equipment passes' })).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Team' })).not.toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Watchlist' })).not.toBeInTheDocument();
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
  expect(screen.getByRole('link', { name: 'Team' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Watchlist' })).toBeInTheDocument();
  expect(screen.getByText('team page')).toBeInTheDocument();
});

it('has every page in the menu of narrow windows, and gives the focus back on Escape', async () => {
  const session = await signedIn('sara.qureshi');
  renderWith(
    session,
    <Shell title="Dashboard" greet>
      <p>today</p>
    </Shell>,
  );
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Good (morning|afternoon|evening), Sara$/);
  const user = userEvent.setup();
  const button = screen.getByRole('button', { name: 'Menu' });
  await user.click(button);
  const menu = document.getElementById('console-menu')!;
  expect(within(menu).getAllByRole('link')).toHaveLength(12);
  await user.keyboard('{Escape}');
  expect(document.getElementById('console-menu')).toBeNull();
  expect(button).toHaveFocus();
});

it('opens the sidebar for the mouse, closes it after, and keeps it open when asked', async () => {
  const session = await signedIn('sara.qureshi');
  renderWith(
    session,
    <Shell title="Dashboard">
      <p>today</p>
    </Shell>,
  );
  const user = userEvent.setup();
  const bar = screen.getByRole('complementary');
  expect(bar).toHaveAttribute('data-open', 'false');
  await user.hover(bar);
  await waitFor(() => expect(bar).toHaveAttribute('data-open', 'true'));
  await user.unhover(bar);
  await waitFor(() => expect(bar).toHaveAttribute('data-open', 'false'));
  const keep = screen.getByRole('button', { name: 'Keep menu open' });
  await user.click(keep);
  expect(keep).toHaveAttribute('aria-pressed', 'true');
  await user.unhover(bar);
  expect(bar).toHaveAttribute('data-open', 'true');
  expect(localStorage.getItem('vp-sidebar-open')).toBe('1');
  await user.click(keep);
});

it('marks every alert as read from the bell', async () => {
  const session = await signedIn('sara.qureshi');
  renderWith(
    session,
    <Shell title="Dashboard">
      <p>today</p>
    </Shell>,
  );
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: /^Alerts, \d+ unread$/ }));
  await user.click(screen.getByRole('button', { name: 'Mark all as read' }));
  expect(await screen.findByRole('button', { name: 'Alerts' })).toBeInTheDocument();
});
