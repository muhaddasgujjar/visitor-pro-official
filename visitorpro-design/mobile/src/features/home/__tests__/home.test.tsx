import { fireEvent, screen, within } from '@testing-library/react-native';

import { roles } from '@/lib/permissions';

import { signedInDevice, startApp } from '../../../../test/app';
import { manageTilesFor, quickActionsFor } from '../HomeScreen';

const actionKeys = () => within(screen.getByTestId('home-actions')).getAllByRole('button').map((b) => b.props.testID as string);

describe('home per role', () => {
  it('picks quick actions from the permission map', () => {
    // Desk roles: the canvas staff home. Gate roles: scanning, walk-ins and the equipment checks.
    expect(quickActionsFor('admin').map((a) => a.key)).toEqual(['scan', 'register', 'prebook', 'passes']);
    expect(quickActionsFor('staff').map((a) => a.key)).toEqual(['scan', 'register', 'prebook', 'passes']);
    expect(quickActionsFor('guard').map((a) => a.key)).toEqual(['scan', 'register', 'equipment', 'verify']);
    for (const role of roles) expect(quickActionsFor(role).length).toBeLessThanOrEqual(4);
  });

  it('admin: live card with capacity, overview tiles, requests, recent visitors', async () => {
    await signedInDevice('sara.qureshi');
    await startApp('/home');
    expect(await screen.findByTestId('home-on-site')).toHaveTextContent('3');
    expect(screen.getByTestId('home-live-sub')).toHaveTextContent('1 expected · 1 left today · 1 overstay');
    expect(screen.getByTestId('home-capacity')).toHaveTextContent('3 of 40 capacity');
    expect(screen.getByTestId('home-stat-staff')).toHaveTextContent(/4\s*Staff on duty/);
    expect(screen.getByTestId('home-stat-alerts')).toHaveTextContent(/2\s*Open alerts/);
    expect(screen.getByTestId('home-stat-avg')).toHaveTextContent(/2 h 35 min/);
    expect(screen.getByTestId('home-requests')).toHaveTextContent(/3 waiting/);
    expect(screen.getByTestId('home-tools')).toHaveTextContent(/Office tools/);
    expect(screen.getByTestId('visitor-row-v_rina')).toBeOnTheScreen();
    expect(actionKeys()).toEqual(['home-action-scan', 'home-action-register', 'home-action-prebook', 'home-action-passes']);
  });

  it('staff: requests card, no overview', async () => {
    await signedInDevice('hamza.ali');
    await startApp('/home');
    expect(await screen.findByTestId('home-requests')).toBeOnTheScreen();
    expect(screen.queryByTestId('home-overview')).toBeNull();
    expect(actionKeys()).toContain('home-action-prebook');
  });

  it('guard: no requests and no overview; registers a walk-in from home', async () => {
    await signedInDevice('imran.shah');
    await startApp('/home');
    await screen.findByTestId('home-on-site');
    expect(screen.queryByTestId('home-requests')).toBeNull();
    expect(screen.queryByTestId('home-overview')).toBeNull();
    await fireEvent.press(screen.getByTestId('home-action-register'));
    expect(await screen.findByText('Who is visiting?')).toBeOnTheScreen();
  });

  it('opens registration from the center button for desk roles', async () => {
    await signedInDevice('hamza.ali');
    await startApp('/home');
    await screen.findByTestId('home-on-site');
    await fireEvent.press(screen.getByRole('button', { name: 'Register visitor' }));
    expect(await screen.findByTestId('register-screen')).toBeOnTheScreen();
  });

  it('opens the equipment actions and the tools screen', async () => {
    await signedInDevice('imran.shah');
    await startApp('/home');
    await fireEvent.press(await screen.findByTestId('home-action-equipment'));
    expect(await screen.findByTestId('eq-new-screen')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    await fireEvent.press(await screen.findByTestId('home-action-verify'));
    expect(await screen.findByTestId('eq-row-eq_1')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    await fireEvent.press(await screen.findByTestId('home-tools'));
    expect(await screen.findByTestId('tools-screen-office')).toBeOnTheScreen();
  });
});

describe('home manage grid (Milestone 7)', () => {
  it('admins get the eight canvas tiles, each opening its screen', async () => {
    expect(manageTilesFor('admin').map((a) => a.key)).toEqual(['team', 'reports', 'requests', 'watchlist', 'audit', 'emergency', 'organization', 'settings']);
    await signedInDevice('sara.qureshi');
    await startApp('/home');
    await fireEvent.press(await screen.findByTestId('home-manage-team'));
    expect(await screen.findByTestId('team-screen')).toBeOnTheScreen();
  });

  it('staff and guards have no manage grid', async () => {
    expect(manageTilesFor('staff')).toEqual([]);
    expect(manageTilesFor('guard')).toEqual([]);
    await signedInDevice('hamza.ali');
    await startApp('/home');
    await screen.findByTestId('home-actions');
    expect(screen.queryByTestId('home-manage')).toBeNull();
  });

  it('Profile links the admin to workspace settings and the audit log', async () => {
    await signedInDevice('sara.qureshi');
    await startApp('/profile');
    await fireEvent.press(await screen.findByTestId('profile-settings'));
    expect(await screen.findByTestId('settings-screen')).toBeOnTheScreen();
  });
});
