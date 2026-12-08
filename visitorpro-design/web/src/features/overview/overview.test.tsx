import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { resetMockApi, signedIn } from '~/test/harness';
import { renderWith } from '~/test/render';

import { Overview } from './overview';

beforeEach(() => resetMockApi());

const card = (label: string) => screen.getByText(label, { selector: 'section > p:first-child' }).closest('section')!;

it('shows today at a glance and the live visitor log from the API', async () => {
  const session = await signedIn('sara.qureshi');
  const summary = await session.api.visits.summary();
  renderWith(session, <Overview />);

  expect(await screen.findByText('On site now')).toBeInTheDocument();
  expect(within(card('On site now')).getByText(String(summary.onSite))).toBeInTheDocument();
  expect(within(card('Checked out today')).getByText(String(summary.leftToday))).toBeInTheDocument();
  expect(within(card('Expected')).getByText(String(summary.expected))).toBeInTheDocument();
  // Live updates are down in this test, so the console says it polls.
  expect(screen.getAllByText('Refreshing every 30 seconds').length).toBeGreaterThan(0);

  const table = await screen.findByRole('table');
  expect(within(table).getByText('Rina Sari')).toBeInTheDocument();
  expect(within(table).getByText('Overstay')).toBeInTheDocument();
  // ID numbers never appear in the log.
  expect(document.body.textContent).not.toMatch(/\d{5}-\d{7}-\d/);
});

it('switches the log between on site, expected and left, by mouse or arrow keys', async () => {
  const session = await signedIn('sara.qureshi');
  renderWith(session, <Overview />);
  const user = userEvent.setup();
  const expectedTab = await screen.findByRole('tab', { name: /Expected/ });
  await user.click(expectedTab);
  expect(expectedTab).toHaveAttribute('aria-selected', 'true');
  expect(await within(screen.getByRole('tabpanel')).findByText('Sana Malik')).toBeInTheDocument();

  await user.keyboard('{ArrowRight}');
  const leftTab = screen.getByRole('tab', { name: /Left/ });
  expect(leftTab).toHaveAttribute('aria-selected', 'true');
  expect(leftTab).toHaveFocus();
  expect(await within(screen.getByRole('tabpanel')).findByText('Hira Farooq')).toBeInTheDocument();
});

it('shows visitors by hour to roles that see reports, and not to staff', async () => {
  const admin = await signedIn('sara.qureshi');
  const { unmount } = renderWith(admin, <Overview />);
  expect(await screen.findByRole('heading', { name: 'Visitors by hour' })).toBeInTheDocument();
  unmount();

  const staff = await signedIn('hamza.ali');
  renderWith(staff, <Overview />);
  expect(await screen.findByRole('heading', { name: 'Today' })).toBeInTheDocument();
  await waitFor(() => expect(screen.queryByRole('heading', { name: 'Visitors by hour' })).not.toBeInTheDocument());
});

it('offers a retry when the API fails', async () => {
  const session = await signedIn('sara.qureshi');
  session.store.setState({ orgId: 'no-such-org' });
  renderWith(session, <Overview />);
  expect(await screen.findByRole('button', { name: 'Try again' }, { timeout: 4000 })).toBeInTheDocument();
});
