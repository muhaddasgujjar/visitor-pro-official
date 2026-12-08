import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { resetMockApi, signedIn } from '~/test/harness';
import { renderWith } from '~/test/render';

import { Equipment } from './equipment';

beforeEach(() => resetMockApi());

const CNIC = /\d{5}-\d{7}-\d/;

it('shows passes out on site first, with counts per tab, and searches by plate', async () => {
  const session = await signedIn('hamza.ali');
  renderWith(session, <Equipment />);
  const user = userEvent.setup();

  const table = await screen.findByRole('table');
  expect(within(table).getByText('EQ-1042')).toBeInTheDocument();
  expect(within(table).getByText('Speakers ×4, Cables ×20')).toBeInTheDocument();
  expect(within(table).queryByText('EQ-1040')).not.toBeInTheDocument();
  expect(await screen.findByRole('button', { name: 'All 3' })).toBeInTheDocument();
  expect(document.body.textContent).not.toMatch(CNIC);

  await user.click(screen.getByRole('button', { name: 'Issues 1' }));
  expect(await within(screen.getByRole('table')).findByText('EQ-1040')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'All 3' }));
  await user.type(screen.getByRole('searchbox'), 'lea 5521');
  await waitFor(() => expect(within(screen.getByRole('table')).queryByText('EQ-1042')).not.toBeInTheDocument());
  expect(within(screen.getByRole('table')).getByText('EQ-1039')).toBeInTheDocument();
});

it('opens a pass with its items and returns, and reveals the driver ID only on request', async () => {
  const session = await signedIn('sara.qureshi');
  renderWith(session, <Equipment />);
  const user = userEvent.setup();

  await user.click(await screen.findByRole('button', { name: 'Issues 1' }));
  await user.click(await screen.findByRole('button', { name: 'Open details for pass EQ-1040' }));
  const drawer = await screen.findByRole('dialog', { name: 'Equipment pass' });
  expect(await within(drawer).findByText('Extension cords')).toBeInTheDocument();
  expect(within(drawer).getAllByText('2 extension cords left at the hall').length).toBeGreaterThan(0);
  expect(within(drawer).getByTestId('driver-id')).not.toHaveTextContent(CNIC);

  await user.click(within(drawer).getByRole('button', { name: 'Show full ID' }));
  await waitFor(() => expect(within(drawer).getByTestId('driver-id')).toHaveTextContent('61101-2233445-9'));
  const audit = await session.api.audit.list({ type: 'id_access' });
  expect(audit.items[0]?.summary).toBe('Sara viewed the driver ID on EQ-1040');

  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
});

it('lets an admin re-open a closed pass with a reason', async () => {
  const session = await signedIn('sara.qureshi');
  renderWith(session, <Equipment />);
  const user = userEvent.setup();

  await user.click(await screen.findByRole('button', { name: 'Issues 1' }));
  await user.click(await screen.findByRole('button', { name: 'Open details for pass EQ-1040' }));
  const drawer = await screen.findByRole('dialog');
  await user.click(await within(drawer).findByRole('button', { name: 'Re-open pass' }));
  await user.click(within(drawer).getByRole('button', { name: 'Re-open' }));
  expect(within(drawer).getByText('Enter a reason.')).toBeInTheDocument();

  await user.type(within(drawer).getByLabelText('Why re-open it?'), 'Cords found in the hall');
  await user.click(within(drawer).getByRole('button', { name: 'Re-open' }));
  expect(await within(drawer).findByText('Re-opened. The pass is out on site again.')).toBeInTheDocument();
  expect(within(drawer).getAllByText('Out on site').length).toBeGreaterThan(0);
  const audit = await session.api.audit.list();
  expect(audit.items[0]?.summary).toMatch(/re-opened EQ-1040: Cords found in the hall/);
});

it('never offers re-open to staff', async () => {
  const session = await signedIn('hamza.ali');
  renderWith(session, <Equipment />);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Issues 1' }));
  await user.click(await screen.findByRole('button', { name: 'Open details for pass EQ-1040' }));
  const drawer = await screen.findByRole('dialog');
  expect(await within(drawer).findByText('Extension cords')).toBeInTheDocument();
  expect(within(drawer).queryByRole('button', { name: 'Re-open pass' })).not.toBeInTheDocument();
});
