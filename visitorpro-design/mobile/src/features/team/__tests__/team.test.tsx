import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import { db } from '@/mocks/db';

import { restartApp, signedInDevice, startApp } from '../../../../test/app';
import { setOnline } from '../../../../test/network';

const membership = (userId: string) => db.current.memberships.find((m) => m.orgId === 'org_crescent' && m.userId === userId);

describe('team (admin)', () => {
  beforeEach(() => signedInDevice('sara.qureshi'));

  it('opens from the tab bar with the counts per role and every member', async () => {
    await startApp('/home');
    await fireEvent.press(await screen.findByRole('tab', { name: 'Team' }));
    expect(await screen.findByTestId('team-list')).toBeOnTheScreen();
    expect(screen.getByLabelText('1 admins')).toBeOnTheScreen();
    expect(screen.getByLabelText('3 staff')).toBeOnTheScreen();
    expect(screen.getByLabelText('2 guards')).toBeOnTheScreen();
    expect(screen.getByTestId('member-imran.shah')).toHaveTextContent(/Imran Shah.*@imran\.shah.*Guard.*Main Gate/);
    expect(screen.getByTestId('member-sara.qureshi')).toHaveTextContent(/Admin.*All sites/);
    expect(screen.getByTestId('member-zoya.rehman')).toHaveTextContent(/Access off/);
    expect(screen.getByRole('switch', { name: 'Access for Zoya Rehman' })).not.toBeChecked();
    // Your own switch is not yours to flip.
    expect(screen.getByRole('switch', { name: 'Access for Sara Qureshi' })).toBeDisabled();
  });

  it('adds a member by username: no such account, already a member, then found and added with a role and site', async () => {
    await startApp('/team');
    await fireEvent.press(await screen.findByTestId('team-add'));
    const sheet = await screen.findByTestId('team-add-sheet');
    expect(within(sheet).getByTestId('team-add-submit')).toBeDisabled();

    await fireEvent.changeText(screen.getByTestId('team-username'), 'nobody.here');
    expect(await screen.findByTestId('team-lookup-none')).toHaveTextContent(/No user with that username/);
    await fireEvent.changeText(screen.getByTestId('team-username'), '@hamza.ali');
    expect(await screen.findByTestId('team-lookup-member')).toHaveTextContent('Already a member of Crescent Tech Park.');
    expect(screen.getByTestId('team-add-submit')).toBeDisabled();

    await fireEvent.changeText(screen.getByTestId('team-username'), 'Ali.Raza');
    expect(await screen.findByTestId('team-lookup-found')).toHaveTextContent(/Ali Raza.*@ali\.raza/);
    expect(screen.getByTestId('team-blurb')).toHaveTextContent(/Registers visitors/);
    await fireEvent.press(within(sheet).getByRole('button', { name: 'Guard' }));
    expect(screen.getByTestId('team-blurb')).toHaveTextContent(/Scans passes/);
    await fireEvent.press(within(sheet).getByRole('button', { name: 'Gate 2' }));
    await fireEvent.press(screen.getByTestId('team-add-submit'));

    expect(await screen.findByText('Ali Raza added to Crescent Tech Park')).toBeOnTheScreen();
    expect(await screen.findByTestId('member-ali.raza')).toHaveTextContent(/Guard.*Gate 2/);
    expect(membership('u_ali')).toMatchObject({ role: 'guard', siteId: 'site_gate2', active: true });
    expect(screen.getByLabelText('3 guards')).toBeOnTheScreen();
  });

  it('switches access off from the list, signing the person out, and back on', async () => {
    await startApp('/team');
    await fireEvent.press(await screen.findByRole('switch', { name: 'Access for Hamza Ali' }));
    expect(await screen.findByText('Access off for Hamza Ali. They were signed out.')).toBeOnTheScreen();
    expect(membership('u_hamza')!.active).toBe(false);
    expect(db.current.audit[0]).toMatchObject({ action: 'member.update', actorName: 'Sara Qureshi' });
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Access for Hamza Ali' })).not.toBeChecked());
    await fireEvent.press(screen.getByRole('switch', { name: 'Access for Hamza Ali' }));
    await waitFor(() => expect(membership('u_hamza')!.active).toBe(true));
  });

  it('changes role and site in the member sheet, and removes after a confirmation', async () => {
    await startApp('/team');
    await fireEvent.press(await screen.findByTestId('member-open-maryam.noor'));
    const sheet = await screen.findByTestId('member-sheet-maryam.noor');
    await fireEvent.press(within(sheet).getByRole('button', { name: 'Admin' }));
    expect(await screen.findByText('Maryam Noor is now Admin')).toBeOnTheScreen();
    expect(membership('u_maryam')!.role).toBe('admin');
    await fireEvent.press(within(sheet).getByRole('button', { name: 'All sites' }));
    await waitFor(() => expect(membership('u_maryam')!.siteId).toBeNull());

    await fireEvent.press(screen.getByTestId('member-remove'));
    expect(screen.getByTestId('member-remove-confirm')).toHaveTextContent(/Remove Maryam Noor\?/);
    await fireEvent.press(screen.getByTestId('member-remove-yes'));
    expect(await screen.findByText('Maryam Noor removed from Crescent Tech Park')).toBeOnTheScreen();
    expect(membership('u_maryam')).toBeUndefined();
    await waitFor(() => expect(screen.queryByTestId('member-maryam.noor')).toBeNull());
    expect(db.current.audit[0]).toMatchObject({ action: 'member.remove' });
  });

  it('does not let an admin change or remove themselves', async () => {
    await startApp('/team');
    await fireEvent.press(await screen.findByTestId('member-open-sara.qureshi'));
    expect(await screen.findByTestId('member-self-note')).toBeOnTheScreen();
    expect(screen.getByTestId('member-remove')).toBeDisabled();
    await fireEvent.press(within(screen.getByTestId('member-sheet-sara.qureshi')).getByRole('button', { name: 'Guard' }));
    expect(await screen.findByText('Ask another admin to change your own role or access.')).toBeOnTheScreen();
    expect(membership('u_sara')!.role).toBe('admin');
  });

  it('shows the offline state; adding needs a connection', async () => {
    const app = await startApp('/team');
    await screen.findByTestId('team-list');
    setOnline(false);
    await restartApp(app, '/team');
    expect(await screen.findByTestId('state-error', {}, { timeout: 4000 })).toHaveTextContent(/You are offline/);
    expect(screen.getByTestId('team-add')).toBeDisabled();
  });

  it('"Add member" on the Organization screen opens the add sheet on the Team tab', async () => {
    await startApp('/organization');
    await fireEvent.press(await screen.findByTestId('org-add-member'));
    expect(await screen.findByTestId('team-add-sheet')).toBeOnTheScreen();
  });
});

describe('team for other roles', () => {
  it('staff have no Team tab and are sent home from its address', async () => {
    await signedInDevice('hamza.ali');
    await startApp('/team');
    expect(await screen.findByTestId('home-actions')).toBeOnTheScreen();
    expect(screen.queryByRole('tab', { name: 'Team' })).toBeNull();
  });
});
