import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { mockDisableMember } from '@/mocks/devtools';
import { db } from '@/mocks/db';
import { storageKeys, writeJson } from '@/lib/storage';
import { useSessionStore } from '@/store/session';

import { secureStoreData } from '../../../../test/secureStoreMock';
import { freshDevice, signedInDevice, startApp } from '../../../../test/app';

const tabNames = () => screen.getAllByRole('tab').map((t) => t.props.accessibilityLabel as string);

describe('app start: restore the session and route by role', () => {
  it('opens the welcome screen on a fresh device', async () => {
    await freshDevice();
    const app = await startApp();
    expect(await screen.findByTestId('welcome-screen')).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/welcome');
  });

  it('restores a guard into the gate layout and rotates the stored refresh token', async () => {
    await signedInDevice('imran.shah');
    const before = secureStoreData.get('vp.refreshToken');
    const app = await startApp();
    expect(await screen.findByTestId('home-screen')).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/home');
    expect(screen.getByTestId('home-name')).toHaveTextContent('Imran Shah');
    expect(tabNames()).toEqual(['Gate', 'On site', 'Alerts', 'Profile']);
    expect(screen.getByRole('button', { name: 'Scan pass' })).toBeOnTheScreen();
    // Rotation on start: a new refresh token replaced the old one, which the server no longer accepts.
    expect(secureStoreData.get('vp.refreshToken')).not.toBe(before);
    expect(db.current.refreshTokens.has(before as string)).toBe(false);
  });

  it('reopens the last active organization with that role', async () => {
    await signedInDevice('sara.qureshi');
    await writeJson(storageKeys.lastOrg('u_sara'), 'org_lakeview');
    await startApp();
    expect(await screen.findByTestId('home-screen')).toBeOnTheScreen();
    expect(screen.getByTestId('org-chip')).toHaveProp('accessibilityHint', 'Lakeview Hotel');
    // Sara is staff in Lakeview: no Team or Reports tab.
    expect(tabNames()).toEqual(['Home', 'Visitors', 'Passes', 'Alerts']);
  });

  it('sends a signed-in user without an organization to onboarding', async () => {
    await signedInDevice('ali.raza');
    const app = await startApp();
    expect(await screen.findByTestId('onboarding-step-profile')).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/onboarding');
  });

  it('signs out a disabled member on start and says why', async () => {
    await signedInDevice('hamza.ali');
    mockDisableMember('u_hamza', 'org_crescent');
    const app = await startApp();
    expect(await screen.findByTestId('login-notice')).toHaveTextContent(/turned off your access/);
    expect(app.getPathname()).toBe('/login');
    expect([...secureStoreData.keys()].filter((k) => k !== 'vp.localDbKey')).toEqual([]);
  });

  it('signs out a member disabled while using the app', async () => {
    await signedInDevice('hamza.ali');
    await startApp();
    await screen.findByTestId('home-screen');
    mockDisableMember('u_hamza', 'org_crescent');

    // The next request fails: the refresh is refused with member_disabled.
    await fireEvent.press(screen.getByRole('button', { name: 'Open profile' }));
    await fireEvent.press(await screen.findByTestId('profile-password'));
    await fireEvent.changeText(await screen.findByTestId('pw-current'), 'visitorpro');
    await fireEvent.changeText(screen.getByTestId('pw-new'), 'new-password-1');
    await fireEvent.changeText(screen.getByTestId('pw-confirm'), 'new-password-1');
    await fireEvent.press(screen.getByTestId('password-submit'));

    expect(await screen.findByTestId('login-notice')).toHaveTextContent(/turned off your access/);
    expect(useSessionStore.getState().status).toBe('signedOut');
    expect([...secureStoreData.keys()].filter((k) => k !== 'vp.localDbKey')).toEqual([]);
  });
});

describe('log in', () => {
  const openLogin = async () => {
    const app = await startApp();
    await fireEvent.press(await screen.findByRole('button', { name: 'Sign in' }));
    await screen.findByTestId('login-screen');
    return app;
  };
  const attempt = async (password: string) => {
    await fireEvent.changeText(screen.getByTestId('login-username'), 'hamza.ali');
    await fireEvent.changeText(screen.getByTestId('login-password'), password);
    await fireEvent.press(screen.getByTestId('login-submit'));
  };

  it('shows the lockout message on the fifth wrong password, and keeps the account locked', async () => {
    await freshDevice();
    await openLogin();
    for (let i = 1; i <= 4; i += 1) {
      await attempt(`wrong-${i}`);
      await waitFor(() => expect(screen.getByTestId('login-error')).toHaveTextContent('Wrong username or password.'));
      expect(db.current.users.find((u) => u.id === 'u_hamza')?.failedLogins).toBe(i);
    }
    await attempt('wrong-5');
    await waitFor(() => expect(screen.getByTestId('login-error')).toHaveTextContent(/locked for 15 minutes/));
    // The right password does not get through while locked.
    await attempt('visitorpro');
    await waitFor(() => expect(db.current.users.find((u) => u.id === 'u_hamza')?.lockedUntil).toBeTruthy());
    expect(screen.getByTestId('login-error')).toHaveTextContent(/locked for 15 minutes/);
    expect(useSessionStore.getState().status).toBe('signedOut');
  });

  it('logs in and lands on the role home', async () => {
    await freshDevice();
    const app = await openLogin();
    await attempt('visitorpro');
    expect(await screen.findByTestId('home-screen')).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/home');
    expect(tabNames()).toEqual(['Home', 'Visitors', 'Passes', 'Alerts']);
  });

  it('validates empty fields without calling the server', async () => {
    await freshDevice();
    await openLogin();
    await fireEvent.press(screen.getByTestId('login-submit'));
    expect(await screen.findAllByText('This is required.')).toHaveLength(2);
  });
});

describe('continue with Google', () => {
  it('makes a new account from Welcome and goes on to onboarding', async () => {
    await freshDevice();
    const app = await startApp();
    await fireEvent.press(await screen.findByTestId('welcome-google'));
    expect(await screen.findByTestId('onboarding-step-profile')).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/onboarding');
    expect(db.current.users.find((u) => u.email === 'demo.google@gmail.com')?.googleEmail).toBe('demo.google@gmail.com');
  });

  it('never signs in to an existing account by its email', async () => {
    await freshDevice();
    const hamza = db.current.users.find((u) => u.id === 'u_hamza')!;
    const before = hamza.email;
    hamza.email = 'demo.google@gmail.com';
    try {
      await startApp();
      await fireEvent.press(await screen.findByTestId('welcome-google'));
      await waitFor(() => expect(screen.getByTestId('welcome-google-error')).toHaveTextContent(/connect Google from your profile/));
      expect(useSessionStore.getState().status).toBe('signedOut');
    } finally {
      hamza.email = before;
    }
  });
});
