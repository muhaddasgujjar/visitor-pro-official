import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';

import { resetMockApi, signedIn } from '~/test/harness';
import { renderWith } from '~/test/render';

import { Visitors } from './visitors';

beforeEach(() => resetMockApi());

const ID = /\d{5}-\d{7}-\d/;

it('lists visitors with counts per status, and filters by status and search', async () => {
  const session = await signedIn('sara.qureshi');
  renderWith(session, <Visitors />);
  const user = userEvent.setup();

  const table = await screen.findByRole('table');
  expect(within(table).getByText('Rina Sari')).toBeInTheDocument();
  expect(within(table).getByText('Sana Malik')).toBeInTheDocument();
  // ID numbers never appear in the table.
  expect(document.body.textContent).not.toMatch(ID);

  await user.click(await screen.findByRole('button', { name: /^Overstay \d+$/ }));
  await waitFor(() => expect(within(screen.getByRole('table')).queryByText('Rina Sari')).not.toBeInTheDocument());
  expect(within(screen.getByRole('table')).getByText('Bilal Ahmed')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: /^All \d+$/ }));
  await user.type(screen.getByRole('searchbox'), 'sana malik');
  await waitFor(() => expect(within(screen.getByRole('table')).queryByText('Rina Sari')).not.toBeInTheDocument());
  expect(within(screen.getByRole('table')).getByText('Sana Malik')).toBeInTheDocument();
  expect(await screen.findByRole('button', { name: /^All 1$/ })).toBeInTheDocument();
});

it('filters by date and says when the dates are the wrong way round', async () => {
  const session = await signedIn('sara.qureshi');
  renderWith(session, <Visitors />);
  const user = userEvent.setup();
  await screen.findByRole('table');

  const tomorrow = new Date(Date.now() + 86_400_000);
  const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  await user.type(screen.getByLabelText('From'), day(tomorrow));
  expect(await screen.findByText('No visitors match these filters.')).toBeInTheDocument();

  await user.type(screen.getByLabelText('To'), day(new Date()));
  expect(screen.getByRole('alert')).toHaveTextContent('The start date must be before the end date.');
  await user.click(screen.getByRole('button', { name: 'Clear dates' }));
  expect(await within(await screen.findByRole('table')).findByText('Rina Sari')).toBeInTheDocument();
});

it('opens a visit, reveals the ID only on request and writes it to the audit log', async () => {
  const session = await signedIn('sara.qureshi');
  renderWith(session, <Visitors />);
  const user = userEvent.setup();

  await user.click(await screen.findByRole('button', { name: 'Open details for Rina Sari' }));
  const drawer = await screen.findByRole('dialog', { name: 'Visit details' });
  expect(await within(drawer).findByText('Business meeting')).toBeInTheDocument();
  expect(within(drawer).getByTestId('visit-id')).not.toHaveTextContent(ID);
  expect(within(drawer).getAllByText('Checked in').length).toBeGreaterThan(0);

  await user.click(within(drawer).getByRole('button', { name: 'Show full ID' }));
  await waitFor(() => expect(within(drawer).getByTestId('visit-id')).toHaveTextContent('35202-1234482-1'));
  const audit = await session.api.audit.list({ type: 'id_access' });
  expect(audit.items[0]?.summary).toMatch(/viewed the ID of Rina Sari/);

  await user.click(within(drawer).getByRole('button', { name: 'Hide ID' }));
  expect(within(drawer).getByTestId('visit-id')).not.toHaveTextContent(ID);

  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
});

it('tells staff when an ID is not theirs to see', async () => {
  const session = await signedIn('hamza.ali');
  renderWith(session, <Visitors />);
  const user = userEvent.setup();
  // Bilal's host is Maryam, so Hamza (staff) may not see his ID.
  await user.click(await screen.findByRole('button', { name: 'Open details for Bilal Ahmed' }));
  const drawer = await screen.findByRole('dialog');
  await user.click(await within(drawer).findByRole('button', { name: 'Show full ID' }));
  expect(await within(drawer).findByRole('alert')).toBeInTheDocument();
  expect(drawer.textContent).not.toMatch(ID);
});

it('exports the filtered table as CSV for admins only', async () => {
  const created: Blob[] = [];
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: (b: Blob) => (created.push(b), 'blob:x'), revokeObjectURL: () => {} }));
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const session = await signedIn('sara.qureshi');
  const { unmount } = renderWith(session, <Visitors />);
  const user = userEvent.setup();

  await user.click(await screen.findByRole('button', { name: /^On site \d+$/ }));
  await user.click(screen.getByRole('button', { name: 'Export CSV' }));
  expect(await screen.findByText(/The export was written to the audit log/)).toBeInTheDocument();
  expect(click).toHaveBeenCalled();
  const csv = await created[0]!.text();
  expect(csv.split('\n')[0]).toBe('visitor,company,phone,host,purpose,status,expected_at,in_at,out_at,pass_number,site');
  expect(csv).toContain('"Rina Sari"');
  expect(csv).not.toContain('"Sana Malik"');
  expect(csv).not.toMatch(ID);
  unmount();

  const staff = await signedIn('hamza.ali');
  renderWith(staff, <Visitors />);
  await screen.findByRole('table');
  expect(screen.queryByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument();
});

it('never shows the last organization\'s visitors after a switch', async () => {
  const session = await signedIn('sara.qureshi');
  renderWith(session, <Visitors />);
  expect(await within(await screen.findByRole('table')).findByText('Rina Sari')).toBeInTheDocument();
  act(() => session.store.setState({ orgId: 'org_lakeview' }));
  expect(screen.queryByText('Rina Sari')).not.toBeInTheDocument();
});
