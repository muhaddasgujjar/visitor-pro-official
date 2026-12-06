import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { db } from '@/mocks/db';
import { useSessionStore } from '@/store/session';

import { freshDevice, restartApp, signedInDevice, startApp } from '../../../../test/app';
import { signInAs } from '../../../../test/mockClient';
import { pushDevice } from '../../../../test/notificationsMock';

const token = pushDevice.token();

describe('push notifications', () => {
  beforeEach(() => signedInDevice('hamza.ali'));

  it('asks only when the member turns notifications on, then registers the phone', async () => {
    await startApp('/home');
    await screen.findByTestId('home-actions');
    // No prompt at start-up, and nothing registered.
    expect(db.current.devices).toEqual([]);
    await fireEvent.press(await screen.findByRole('tab', { name: /Alerts/ }));
    await fireEvent.press(await screen.findByTestId('push-turn-on'));
    await waitFor(() => expect(db.current.devices).toEqual([{ userId: 'u_hamza', token, platform: Platform.OS }]));
    await waitFor(() => expect(screen.queryByTestId('push-card')).toBeNull());
  });

  it('says how to turn notifications on when the phone blocks them', async () => {
    pushDevice.setPermission('denied');
    await startApp('/alerts');
    expect(await screen.findByTestId('push-card')).toHaveTextContent(/Turn them on in the phone settings/);
    expect(screen.queryByTestId('push-turn-on')).toBeNull();
  });

  it('registers again on the next start when already allowed, shows pushes in the foreground and refreshes the count', async () => {
    pushDevice.setPermission('granted');
    await startApp('/home');
    await waitFor(() => expect(db.current.devices.map((d) => d.userId)).toEqual(['u_hamza']));
    expect(await screen.findByRole('tab', { name: 'Alerts, 2 unread' })).toBeOnTheScreen();
    // A guard starts an emergency: the mock server pushes to every member's phone.
    const imran = await signInAs('imran.shah');
    await act(() => imran.emergency.start());
    await waitFor(() => expect(pushDevice.shown().map((n) => n.title)).toContain('Emergency mode started'));
    expect(pushDevice.shown().at(-1)?.data).toMatchObject({ url: '/emergency', orgId: 'org_crescent' });
    expect(await screen.findByRole('tab', { name: 'Alerts, 3 unread' })).toBeOnTheScreen();
    expect(await screen.findByTestId('emergency-banner')).toBeOnTheScreen();
  });

  it('a tap while the app runs opens the screen in the push', async () => {
    await startApp('/home');
    await screen.findByTestId('home-actions');
    await act(() => pushDevice.tap({ url: '/visit/v_bilal', orgId: 'org_crescent', type: 'overstay' }));
    expect(await screen.findByTestId('visit-name')).toHaveTextContent('Bilal Ahmed');
  });

  it('a tap that opens the app from closed waits for the session, then opens its screen', async () => {
    pushDevice.openedFrom({ url: '/pass/p_v_sana', orgId: 'org_crescent' });
    await startApp('/');
    expect(await screen.findByTestId('pass-qr')).toBeOnTheScreen();
  });

  it('a tap while signed out waits for log-in, then opens its screen', async () => {
    await freshDevice();
    pushDevice.openedFrom({ url: '/visit/v_bilal', orgId: 'org_crescent' });
    await startApp('/');
    expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId('login-username'), 'hamza.ali');
    await fireEvent.changeText(screen.getByTestId('login-password'), 'visitorpro');
    await fireEvent.press(screen.getByTestId('login-submit'));
    expect(await screen.findByTestId('visit-name')).toHaveTextContent('Bilal Ahmed');
  });

  it('a tap for another of the member’s organizations switches to it first', async () => {
    await signedInDevice('imran.shah');
    await startApp('/home');
    await screen.findByTestId('home-actions');
    expect(useSessionStore.getState().orgId).toBe('org_crescent');
    await act(() => pushDevice.tap({ url: '/alerts', orgId: 'org_lakeview' }));
    await waitFor(() => expect(useSessionStore.getState().orgId).toBe('org_lakeview'));
    expect(await screen.findByTestId('alerts-screen')).toBeOnTheScreen();
  });

  it('ignores a tap without a screen, and unregisters the phone on sign-out', async () => {
    pushDevice.setPermission('granted');
    const app = await startApp('/home');
    await waitFor(() => expect(db.current.devices).toHaveLength(1));
    await act(() => pushDevice.tap({ url: 'https://evil.example', orgId: 'org_crescent' }));
    expect(screen.getByTestId('home-screen')).toBeOnTheScreen();
    await restartApp(app, '/profile');
    await fireEvent.press(await screen.findByTestId('profile-logout'));
    await waitFor(() => expect(db.current.devices).toEqual([]));
  });
});
