import { fireEvent, screen } from '@testing-library/react-native';

import { accessFor, canOpen, useDeepLinkStore } from '@/lib/deepLink';

import { freshDevice, signedInDevice, startApp } from '../../../../test/app';

describe('deep links opened while the session restores', () => {
  beforeEach(() => useDeepLinkStore.setState({ pendingHref: null }));

  it('lands a signed-in user on the linked screen after the restore', async () => {
    await signedInDevice('sara.qureshi');
    const app = await startApp('/profile');
    expect(await screen.findByTestId('profile-screen')).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/profile');
    expect(useDeepLinkStore.getState().pendingHref).toBeNull();
  });

  it('keeps the query string of the link', async () => {
    await signedInDevice('sara.qureshi');
    const app = await startApp('/change-password?from=link');
    expect(await screen.findByTestId('password-screen')).toBeOnTheScreen();
    expect(app.getSearchParams()).toMatchObject({ from: 'link' });
  });

  it('asks a signed-out user to log in, then opens the link', async () => {
    await freshDevice();
    const app = await startApp('/profile');
    expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
    expect(useDeepLinkStore.getState().pendingHref).toBe('/profile');

    await fireEvent.changeText(screen.getByTestId('login-username'), 'hamza.ali');
    await fireEvent.changeText(screen.getByTestId('login-password'), 'visitorpro');
    await fireEvent.press(screen.getByTestId('login-submit'));
    expect(await screen.findByTestId('profile-screen')).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/profile');
    expect(useDeepLinkStore.getState().pendingHref).toBeNull();
  });

  it('opens an auth link for a signed-out user and drops it for a signed-in one', async () => {
    await freshDevice();
    await startApp('/signup');
    expect(await screen.findByTestId('signup-screen')).toBeOnTheScreen();

    await signedInDevice('hamza.ali');
    const app = await startApp('/login');
    expect(await screen.findByTestId('home-screen')).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/home');
    expect(useDeepLinkStore.getState().pendingHref).toBeNull();
  });

  it('classifies paths', () => {
    expect(accessFor('/login')).toBe('signedOut');
    expect(accessFor('/join?code=CTP-4821')).toBe('signedIn');
    expect(accessFor('/visitors/v_1')).toBe('org');
    expect(canOpen('/visitors/v_1', { signedIn: true, hasOrg: false })).toBe(false);
  });
});
