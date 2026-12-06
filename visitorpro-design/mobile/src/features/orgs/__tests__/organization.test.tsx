import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';

import { db } from '@/mocks/db';
import { useSessionStore } from '@/store/session';

import { signedInDevice, startApp } from '../../../../test/app';
import { signInAs } from '../../../../test/mockClient';

const crescent = () => db.current.orgs.find((o) => o.id === 'org_crescent')!;

describe('organization (admin)', () => {
  beforeEach(() => signedInDevice('sara.qureshi'));

  it('shows the organization with its counts, type, join code and sites', async () => {
    await startApp('/home');
    await fireEvent.press(await screen.findByTestId('home-manage-organization'));
    expect(await screen.findByTestId('org-head')).toHaveTextContent(/Crescent Tech Park.*Office · CTP-4821/);
    await waitFor(() => expect(screen.getByTestId('org-stat-members')).toHaveTextContent('6Members'));
    expect(screen.getByTestId('org-stat-sites')).toHaveTextContent('2Sites');
    await waitFor(() => expect(screen.getByTestId('org-stat-visits')).toHaveTextContent(/^\d+Visitor records$/));
    expect(screen.getByRole('button', { name: 'Office' })).toBeSelected();
    expect(screen.getByTestId('org-code')).toHaveTextContent('CTP-4821');
    expect(screen.getByTestId('org-sites')).toHaveTextContent(/Main Gate.*Gate 2/);
    expect(await screen.findByText('No one is waiting to join.')).toBeOnTheScreen();
  });

  it('copies the join code, and makes a new one that replaces it', async () => {
    await startApp('/organization');
    await fireEvent.press(await screen.findByTestId('org-copy-code'));
    await waitFor(() => expect(Clipboard.setStringAsync).toHaveBeenCalledWith('CTP-4821'));
    expect(await screen.findByText('Join code CTP-4821 copied')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('org-new-code'));
    await waitFor(() => expect(crescent().code).not.toBe('CTP-4821'));
    const code = crescent().code;
    expect(await screen.findByText(`New join code ${code}. The old one no longer works.`)).toBeOnTheScreen();
    expect(screen.getByTestId('org-code')).toHaveTextContent(code);
    expect(useSessionStore.getState().orgs.find((o) => o.id === 'org_crescent')!.code).toBe(code);
  });

  it('approves and declines people who used the join code', async () => {
    const ali = await signInAs('ali.raza');
    await ali.orgs.join({ code: 'CTP-4821' });
    await startApp('/organization');
    expect(await screen.findByText('Join requests (1)')).toBeOnTheScreen();
    expect(screen.getByTestId('org-join-ali.raza')).toHaveTextContent(/Ali Raza.*@ali\.raza · used your join code/);
    await fireEvent.press(screen.getByTestId('org-join-approve-ali.raza'));
    expect(await screen.findByText('Ali Raza joined as Staff')).toBeOnTheScreen();
    expect(db.current.memberships.find((m) => m.orgId === 'org_crescent' && m.userId === 'u_ali')).toMatchObject({ role: 'staff', active: true });
    expect(await screen.findByText('Join requests (0)')).toBeOnTheScreen();
    await waitFor(() => expect(screen.getByTestId('org-stat-members')).toHaveTextContent('7Members'));
  });

  it('changes the type of place, and the playbook follows', async () => {
    await startApp('/organization');
    await fireEvent.press(await screen.findByRole('button', { name: 'Hotel' }));
    expect(await screen.findByText('Type of place: Hotel. Scenarios and rules follow it.')).toBeOnTheScreen();
    expect(crescent().type).toBe('hotel');
    expect(useSessionStore.getState().orgs.find((o) => o.id === 'org_crescent')!.type).toBe('hotel');
    expect(db.current.audit[0]).toMatchObject({ action: 'org.update', type: 'admin' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Hotel' })).toBeSelected());
  });
});
