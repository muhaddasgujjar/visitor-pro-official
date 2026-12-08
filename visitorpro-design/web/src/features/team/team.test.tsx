import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { db } from '@/mocks/db';

import { resetMockApi, signedIn } from '~/test/harness';
import { renderWith } from '~/test/render';

import { Team } from './team';

beforeEach(() => resetMockApi());

const rowOf = async (name: string) => (await screen.findByText(name)).closest('tr')!;

it('finds an account by username and adds it to the team', async () => {
  const session = await signedIn('sara.qureshi');
  renderWith(session, <Team />);
  const user = userEvent.setup();
  await screen.findByRole('table');

  await user.type(screen.getByLabelText('Username'), 'nobody.here');
  await user.click(screen.getByRole('button', { name: 'Find' }));
  expect(await screen.findByText('No account uses that username.')).toBeInTheDocument();

  await user.clear(screen.getByLabelText('Username'));
  await user.type(screen.getByLabelText('Username'), 'hamza.ali');
  await user.click(screen.getByRole('button', { name: 'Find' }));
  expect(await screen.findByText('Hamza Ali is already on the team.')).toBeInTheDocument();

  await user.clear(screen.getByLabelText('Username'));
  await user.type(screen.getByLabelText('Username'), '@ali.raza');
  await user.click(screen.getByRole('button', { name: 'Find' }));
  expect(await screen.findByText('Found Ali Raza (@ali.raza).')).toBeInTheDocument();
  await user.selectOptions(screen.getByLabelText('Role'), 'guard');
  await user.click(screen.getByRole('button', { name: 'Add to team' }));
  expect(await screen.findByText('Ali Raza was added as Guard.')).toBeInTheDocument();
  const row = await rowOf('Ali Raza');
  expect(within(row).getByLabelText('Role for Ali Raza')).toHaveValue('guard');
});

it('changes a role, turns access off and on, and removes after asking', async () => {
  const session = await signedIn('sara.qureshi');
  renderWith(session, <Team />);
  const user = userEvent.setup();

  const hamza = await rowOf('Hamza Ali');
  await user.selectOptions(within(hamza).getByLabelText('Role for Hamza Ali'), 'admin');
  await waitFor(async () => expect(within(await rowOf('Hamza Ali')).getByLabelText('Role for Hamza Ali')).toHaveValue('admin'));

  const zoya = await rowOf('Zoya Rehman');
  expect(within(zoya).getByText('Access off')).toBeInTheDocument();
  await user.click(within(zoya).getByRole('button', { name: 'Turn on access' }));
  await waitFor(async () => expect(within(await rowOf('Zoya Rehman')).getByText('Active')).toBeInTheDocument());

  const kamran = await rowOf('Kamran Butt');
  await user.click(within(kamran).getByRole('button', { name: 'Remove' }));
  expect(within(kamran).getByText('Remove Kamran Butt from the team?')).toBeInTheDocument();
  await user.click(within(kamran).getByRole('button', { name: 'Yes, remove' }));
  await waitFor(() => expect(screen.queryByText('Kamran Butt')).not.toBeInTheDocument());

  const audit = await session.api.audit.list({ type: 'admin' });
  expect(audit.items.map((a) => a.summary)).toEqual(expect.arrayContaining(['Sara removed Kamran Butt', 'Sara changed access for Hamza Ali']));
});

it('never lets you change your own access', async () => {
  const session = await signedIn('sara.qureshi');
  renderWith(session, <Team />);
  const me = await rowOf('Sara Qureshi');
  expect(within(me).getByLabelText('Role for Sara Qureshi')).toBeDisabled();
  expect(within(me).queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument();
  expect(within(me).getByText('You cannot change your own access here.')).toBeInTheDocument();
});

it('approves a request to join with the chosen role', async () => {
  db.current.joinRequests.push({
    id: 'jr_ali',
    orgId: 'org_crescent',
    orgName: 'Crescent Tech Park',
    userId: 'u_ali',
    username: 'ali.raza',
    name: 'Ali Raza',
    status: 'pending',
    createdAt: new Date().toISOString(),
  });
  const session = await signedIn('sara.qureshi');
  renderWith(session, <Team />);
  const user = userEvent.setup();

  await user.selectOptions(await screen.findByLabelText('Role for Ali Raza'), 'guard');
  await user.click(screen.getByRole('button', { name: 'Approve' }));
  expect(await screen.findByText('No one is waiting to join.')).toBeInTheDocument();
  const row = await rowOf('Ali Raza');
  expect(within(row).getByLabelText('Role for Ali Raza')).toHaveValue('guard');
});
