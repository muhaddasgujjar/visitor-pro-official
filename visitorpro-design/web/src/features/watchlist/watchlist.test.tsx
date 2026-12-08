import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { resetMockApi, signedIn } from '~/test/harness';
import { renderWith } from '~/test/render';

import { Watchlist } from './watchlist';
import { checkWatch } from './watchlist-rules';

beforeEach(() => resetMockApi());

describe('checkWatch', () => {
  const base = { name: '', idNumber: '', reason: 'banned' as const, note: '' };
  it('needs a name or an ID number', () => {
    expect(checkWatch(base).problems.map((p) => p.message)).toEqual(['watchlist.err.who']);
    expect(checkWatch({ ...base, idNumber: '35202-1234567-1' }).input).toEqual({ idNumber: '35202-1234567-1', reason: 'banned' });
  });
  it('checks the name, the number and the note for Other', () => {
    expect(checkWatch({ ...base, name: 'A' }).problems[0]?.message).toBe('watchlist.err.name');
    expect(checkWatch({ ...base, idNumber: '123' }).problems[0]?.message).toBe('watchlist.err.id');
    expect(checkWatch({ ...base, name: 'Some One', reason: 'other' }).problems[0]?.message).toBe('watchlist.err.note');
    expect(checkWatch({ ...base, name: ' Some One ', reason: 'other', note: ' Threats ' }).input).toEqual({ name: 'Some One', reason: 'other', note: 'Threats' });
  });
});

it('lists entries with masked numbers only, adds and removes after asking', async () => {
  const session = await signedIn('sara.qureshi');
  renderWith(session, <Watchlist />);
  const user = userEvent.setup();

  const table = await screen.findByRole('table');
  expect(within(table).getByText('Kashif M.')).toBeInTheDocument();
  expect(document.body.textContent).not.toContain('35202-9988552-1');

  await user.click(screen.getByRole('button', { name: 'Add to watchlist' }));
  expect(screen.getByText('Enter a name or an ID number.')).toBeInTheDocument();

  await user.type(screen.getByLabelText('Name (optional)'), 'Tariq Jamil');
  await user.selectOptions(screen.getByLabelText('Reason'), 'other');
  await user.click(screen.getByRole('button', { name: 'Add to watchlist' }));
  expect(screen.getByText('Say why this person is on the watchlist.')).toBeInTheDocument();
  await user.type(screen.getByLabelText('Note'), 'Threatened reception staff');
  await user.click(screen.getByRole('button', { name: 'Add to watchlist' }));
  expect(await screen.findByText('Added to the watchlist.')).toBeInTheDocument();
  const row = (await within(screen.getByRole('table')).findByText('Tariq Jamil')).closest('tr')!;
  expect(within(row).getByText('Threatened reception staff')).toBeInTheDocument();

  await user.click(within(row).getByRole('button', { name: 'Remove' }));
  await user.click(within(row).getByRole('button', { name: 'Yes, remove' }));
  await waitFor(() => expect(screen.queryByText('Tariq Jamil')).not.toBeInTheDocument());

  const audit = await session.api.audit.list({ type: 'admin' });
  expect(audit.items[0]?.summary).toBe('Sara removed Tariq Jamil from the watchlist');
});
