import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { queryClient } from '@/lib/queryClient';
import { readJson, storageKeys } from '@/lib/storage';
import { useSessionStore } from '@/store/session';

import { restartApp, signedInDevice, startApp } from '../../../../test/app';

const tabNames = () => screen.getAllByRole('tab').map((t) => t.props.accessibilityLabel as string);

describe('organization switcher', () => {
  beforeEach(() => signedInDevice('sara.qureshi'));

  it('swaps every organization-scoped part of the app', async () => {
    const app = await startApp();
    await screen.findByTestId('home-screen');

    // Crescent Tech Park: Sara is admin, an office, with visitors on site.
    expect(screen.getByTestId('org-chip')).toHaveProp('accessibilityHint', 'Crescent Tech Park');
    expect(await screen.findByTestId('home-on-site')).toHaveTextContent('3');
    expect(screen.getByTestId('home-tools')).toHaveTextContent(/Office tools/);
    expect(tabNames()).toEqual(['Home', 'Visitors', 'Team', 'Reports']);

    await fireEvent.press(screen.getByTestId('org-chip'));
    expect(await screen.findByText('Your organizations')).toBeOnTheScreen();
    expect(screen.getByTestId('switcher-org-org_crescent')).toHaveProp('accessibilityState', { selected: true });
    expect(screen.getByTestId('switcher-org-org_lakeview')).toHaveProp('accessibilityLabel', 'Lakeview Hotel, Staff');
    await fireEvent.press(screen.getByTestId('switcher-org-org_lakeview'));

    // Lakeview Hotel: staff, a hotel, no visitors yet.
    expect(await screen.findByTestId('toast-success')).toHaveTextContent('Switched to Lakeview Hotel');
    await waitFor(() => expect(screen.getByTestId('org-chip')).toHaveProp('accessibilityHint', 'Lakeview Hotel'));
    expect(await screen.findByText('No visitors on site')).toBeOnTheScreen();
    expect(screen.getByTestId('home-on-site')).toHaveTextContent('0');
    expect(screen.queryByTestId('home-recent')).toBeNull();
    expect(screen.getByTestId('home-tools')).toHaveTextContent(/Hotel tools/);
    expect(tabNames()).toEqual(['Home', 'Visitors', 'Passes', 'Alerts']);
    expect(app.getPathname()).toBe('/home');

    // Requests now carry the new organization, and the old one's cached data is gone.
    expect(useSessionStore.getState().orgId).toBe('org_lakeview');
    const cachedOrgs = queryClient.getQueryCache().getAll().filter((q) => q.queryKey[0] === 'org').map((q) => q.queryKey[1]);
    expect(cachedOrgs).not.toContain('org_crescent');
    expect(await readJson(storageKeys.lastOrg('u_sara'))).toBe('org_lakeview');
  });

  it('keeps the switched organization after a restart', async () => {
    const first = await startApp();
    await fireEvent.press(await screen.findByTestId('org-chip'));
    await fireEvent.press(await screen.findByTestId('switcher-org-org_lakeview'));
    await waitFor(() => expect(useSessionStore.getState().orgId).toBe('org_lakeview'));

    await restartApp(first);
    await screen.findByTestId('home-screen');
    expect(screen.getByTestId('org-chip')).toHaveProp('accessibilityHint', 'Lakeview Hotel');
    // Plain storage never held a token through all of this.
    const keys = await AsyncStorage.getAllKeys();
    const values = (await AsyncStorage.multiGet(keys)).map(([, v]) => v ?? '').join('\n');
    expect(values).not.toMatch(/\b(at|rt)_t_/);
  });

  it('switches from the profile screen too, and lists what the role can do', async () => {
    await startApp();
    await fireEvent.press(await screen.findByRole('button', { name: 'Open profile' }));
    expect(await screen.findByTestId('profile-abilities')).toHaveTextContent(/Add, change and disable team members/);
    await fireEvent.press(screen.getByTestId('profile-org'));
    await fireEvent.press(await screen.findByTestId('switcher-org-org_lakeview'));
    // As staff in Lakeview the list follows the permission map: no team management, only own ID images.
    await waitFor(() => expect(screen.getByTestId('profile-abilities')).not.toHaveTextContent(/team members/));
    expect(screen.getByTestId('profile-abilities')).toHaveTextContent(/View ID images of your own visitors/);
  });

  it('opens create and join from the sheet', async () => {
    const app = await startApp();
    await fireEvent.press(await screen.findByTestId('org-chip'));
    await fireEvent.press(await screen.findByTestId('switcher-create'));
    expect(await screen.findByTestId('onboarding-step-org')).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/org-new');
    // The additional-organization flow skips the profile step.
    expect(screen.getByText('Step 1 of 4')).toBeOnTheScreen();
  });
});
