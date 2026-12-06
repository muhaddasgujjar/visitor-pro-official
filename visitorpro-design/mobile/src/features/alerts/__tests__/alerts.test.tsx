import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import { db } from '@/mocks/db';

import { restartApp, signedInDevice, startApp } from '../../../../test/app';
import { setOnline } from '../../../../test/network';

const alertsTab = (count?: number) => screen.findByRole('tab', { name: count ? `Alerts, ${count} unread` : 'Alerts' });

describe('alerts and unread counts', () => {
  beforeEach(() => signedInDevice('hamza.ali'));

  it('shows the real unread count on the Alerts tab and the Home bell, and clears it when read', async () => {
    await startApp('/home');
    expect(await alertsTab(2)).toBeOnTheScreen();
    expect(await screen.findByRole('button', { name: 'Alerts, 2 unread' })).toBeOnTheScreen();
    expect(screen.getByTestId('tab-badge-alerts')).toHaveTextContent('2');
    expect(screen.getByTestId('icon-badge')).toBeOnTheScreen();

    await fireEvent.press(await alertsTab(2));
    expect(await screen.findByTestId('alert-unread-al_1')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('alerts-read-all'));
    await waitFor(() => expect(screen.queryByTestId('alert-unread-al_1')).toBeNull());
    expect(await alertsTab()).toBeOnTheScreen();
    expect(screen.queryByTestId('tab-badge-alerts')).toBeNull();
    // Read state belongs to the member: the admin still has hers.
    expect(db.current.alerts.find((a) => a.id === 'al_1')?.readBy).toEqual({ u_hamza: expect.any(String) });
  });

  it('has no dot when nothing is unread', async () => {
    for (const a of db.current.alerts) a.readBy.u_hamza = new Date().toISOString();
    await startApp('/home');
    expect(await screen.findByRole('button', { name: 'Alerts' })).toBeOnTheScreen();
    expect(screen.queryByTestId('icon-badge')).toBeNull();
    expect(screen.queryByTestId('tab-badge-alerts')).toBeNull();
  });

  it('opens the related visitor and marks the alert read, filtering by unread', async () => {
    await startApp('/alerts');
    expect(await screen.findByTestId('alert-al_1')).toHaveTextContent(/Overstay.*Bilal Ahmed overstayed/);
    await fireEvent.press(screen.getByTestId('alert-al_1'));
    expect(await screen.findByTestId('visit-name')).toHaveTextContent('Bilal Ahmed');
    await waitFor(() => expect(db.current.alerts.find((a) => a.id === 'al_1')?.readBy.u_hamza).toBeTruthy());
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Unread · 1' }));
    await waitFor(() => expect(screen.queryByTestId('alert-al_1')).toBeNull());
    expect(await screen.findByTestId('alert-al_2')).toBeOnTheScreen();
  });

  it('opens an equipment pass and the requests list from their alerts', async () => {
    await signedInDevice('sara.qureshi');
    db.current.alerts.unshift({ id: 'al_eq', orgId: 'org_crescent', type: 'mismatch', targetId: 'eq_1', target: { type: 'equipment', id: 'eq_1' }, title: 'Equipment mismatch on EQ-1042', body: '2 cables missing', at: new Date().toISOString(), readBy: {}, audience: 'equipment.verify' });
    const app = await startApp('/alerts');
    await fireEvent.press(await screen.findByTestId('alert-al_eq'));
    expect(await screen.findByTestId('equipment-number')).toHaveTextContent('EQ-1042');
    expect(screen.getByText('·····-·······-7781')).toBeOnTheScreen();
    await restartApp(app, '/alerts');
    await fireEvent.press(await screen.findByTestId('alert-al_2'));
    expect(await screen.findByTestId('requests-screen')).toBeOnTheScreen();
  });

  it('shows the overstay alert once on Home and Alerts when a pass window ends with the visitor on site', async () => {
    db.current.passes.find((p) => p.visitId === 'v_rina')!.validTo = new Date(Date.now() - 60_000).toISOString();
    const app = await startApp('/home');
    expect(await screen.findByTestId('home-overstay')).toHaveTextContent(/2 visitors overstayed/);
    expect(await alertsTab(3)).toBeOnTheScreen();
    await restartApp(app, '/alerts');
    expect(await screen.findByText('Rina Sari overstayed')).toBeOnTheScreen();
    expect(screen.getAllByText('Rina Sari overstayed')).toHaveLength(1);
    expect(db.current.alerts.filter((a) => a.type === 'overstay' && a.targetId === 'v_rina')).toHaveLength(1);
  });

  it('shows the empty, error and offline states', async () => {
    db.current.alerts = [];
    const app = await startApp('/alerts');
    expect(await screen.findByText('No alerts')).toBeOnTheScreen();
    setOnline(false);
    await restartApp(app, '/alerts');
    expect(await screen.findByTestId('state-error', {}, { timeout: 4000 })).toHaveTextContent(/You are offline/);
    expect(within(screen.getByTestId('alerts-screen')).getByTestId('state-offline')).toBeOnTheScreen();
  });
});
