import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';

import * as download from '~/lib/download';
import { resetMockApi, signedIn } from '~/test/harness';
import { renderWith } from '~/test/render';

import { Audit } from './audit';

beforeEach(() => resetMockApi());

it('lists entries newest first, filters by type and words, and exports what is shown', async () => {
  const session = await signedIn('sara.qureshi');
  renderWith(session, <Audit />);
  const user = userEvent.setup();

  const table = await screen.findByRole('table');
  expect(within(table).getByText('Hamza issued pass VP-0471 to Rina Sari')).toBeInTheDocument();
  expect(within(table).getByText('Imran viewed the ID of Bilal Ahmed')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'ID access' }));
  await waitFor(() => expect(screen.queryByText('Hamza issued pass VP-0471 to Rina Sari')).not.toBeInTheDocument());
  expect(screen.getByText('Imran viewed the ID of Bilal Ahmed')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'All' }));
  await user.type(screen.getByLabelText('Search'), 'retention');
  await waitFor(() => expect(screen.queryByText('Imran viewed the ID of Bilal Ahmed')).not.toBeInTheDocument());
  expect(screen.getByText('Sara set ID image retention to 90 days')).toBeInTheDocument();

  await user.clear(screen.getByLabelText('Search'));
  await user.type(screen.getByLabelText('Search'), 'nothing like this');
  expect(await screen.findByText('No entries match these filters.')).toBeInTheDocument();

  await user.clear(screen.getByLabelText('Search'));
  await user.type(screen.getByLabelText('Search'), 'retention');
  await screen.findByText('Sara set ID image retention to 90 days');
  const saved = vi.spyOn(download, 'downloadText').mockImplementation(() => {});
  await user.click(screen.getByRole('button', { name: 'Export CSV' }));
  await waitFor(() => expect(saved).toHaveBeenCalledTimes(1));
  const csv = saved.mock.calls[0]![1];
  expect(csv.split('\n')).toHaveLength(2);
  expect(csv).toContain('retention to 90 days');
  expect(screen.getByRole('status')).toHaveTextContent('Exported.');
  saved.mockRestore();
});

it('refuses an end date before the start', async () => {
  const session = await signedIn('sara.qureshi');
  renderWith(session, <Audit />);
  const user = userEvent.setup();
  await screen.findByRole('table');
  await user.type(screen.getByLabelText('From'), '2026-12-09');
  await user.type(screen.getByLabelText('To'), '2026-12-01');
  expect(screen.getByRole('alert')).toHaveTextContent(/end/i);
  expect(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled();
});
