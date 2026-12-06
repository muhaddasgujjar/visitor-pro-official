import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { db } from '@/mocks/db';
import { readJson, storageKeys } from '@/lib/storage';

import { restartApp, signedInDevice, startApp } from '../../../../test/app';
import type { OnboardingDraft } from '../draft';

/** Ali Raza is signed in but belongs to no organization, so the app opens onboarding. */
async function openOnboarding() {
  const app = await startApp();
  await screen.findByTestId('onboarding-step-profile');
  return app;
}

async function fillToSite() {
  await fireEvent.changeText(screen.getByTestId('onb-name'), 'Ali Raza');
  await fireEvent.changeText(screen.getByTestId('onb-title'), 'Facility manager');
  await fireEvent.press(screen.getByTestId('onboarding-next'));
  await screen.findByTestId('onboarding-step-org');
  await fireEvent.changeText(screen.getByTestId('onb-org-name'), 'Harbor Logistics');
  await fireEvent.press(screen.getByText('Warehouse'));
  await fireEvent.press(screen.getByTestId('onboarding-next'));
  await screen.findByTestId('onboarding-step-size');
  await fireEvent.press(screen.getByText('51 to 200'));
  await fireEvent.press(screen.getByTestId('onboarding-next'));
  await screen.findByTestId('onboarding-step-site');
}

describe('onboarding', () => {
  beforeEach(() => signedInDevice('ali.raza'));

  it('resumes on the step the user left, with what they typed, after the app restarts', async () => {
    const first = await openOnboarding();
    await fillToSite();
    await fireEvent.changeText(screen.getByTestId('onb-site'), 'North Dock');

    // The draft is on the device (plain storage: it holds no secrets).
    const draft = await readJson<OnboardingDraft>(storageKeys.onboarding('u_ali', 'first'));
    expect(draft).toMatchObject({ step: 'site', siteName: 'North Dock', size: '51-200', org: { name: 'Harbor Logistics', type: 'warehouse' } });

    // App killed and started again.
    await restartApp(first);
    expect(await screen.findByTestId('onboarding-step-site')).toBeOnTheScreen();
    expect(screen.getByTestId('onb-site')).toHaveDisplayValue('North Dock');
    expect(screen.getByText('Step 4 of 5')).toBeOnTheScreen();

    // Going back shows the earlier answers too.
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Back' }));
    expect(await screen.findByTestId('onb-org-name')).toHaveDisplayValue('Harbor Logistics');
  });

  it('starts every step at the top: each step mounts its own scroll view', async () => {
    await openOnboarding();
    const profileStep = screen.getByTestId('onboarding-step-profile');
    await fireEvent.scroll(screen.getByTestId('onb-name'), { nativeEvent: { contentOffset: { y: 600 } } });
    await fireEvent.press(screen.getByTestId('onboarding-next'));
    const orgStep = await screen.findByTestId('onboarding-step-org');
    expect(orgStep).not.toBe(profileStep);
    expect(screen.queryByTestId('onboarding-step-profile')).toBeNull();
  });

  it('keeps the user on a step until it is valid', async () => {
    await openOnboarding();
    await fillToSite();
    await fireEvent.press(screen.getByTestId('onboarding-next'));
    expect(await screen.findByText('Name your first gate or desk.')).toBeOnTheScreen();
    expect(screen.getByTestId('onboarding-step-site')).toBeOnTheScreen();
  });

  it('creates the organization once with the chosen policies and opens it', async () => {
    const app = await openOnboarding();
    await fillToSite();
    await fireEvent.changeText(screen.getByTestId('onb-site'), 'North Dock');
    await fireEvent.press(screen.getByTestId('onboarding-next'));
    await screen.findByTestId('onboarding-step-policies');

    await fireEvent(screen.getByRole('switch', { name: 'Required for every visitor' }), 'valueChange', true);
    await fireEvent(screen.getByRole('switch', { name: 'Host approval' }), 'valueChange', true);
    await fireEvent.press(screen.getByText('180 days'));
    // Terms are required.
    await fireEvent.press(screen.getByTestId('onboarding-next'));
    expect(await screen.findByText('Agree to the terms to continue.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('checkbox'));
    await fireEvent.press(screen.getByTestId('onboarding-next'));

    expect(await screen.findByTestId('onboarding-done')).toBeOnTheScreen();
    const created = db.current.orgs.filter((o) => o.name === 'Harbor Logistics');
    expect(created).toHaveLength(1);
    const org = created[0]!;
    expect(org).toMatchObject({ type: 'warehouse', size: '51-200', photoPolicy: 'required', retentionDays: 180 });
    expect(org.sites[0]?.name).toBe('North Dock');
    expect(db.current.settings[org.id]).toMatchObject({ hostApproval: true, requirePhoto: true, retentionDays: 180 });
    expect(db.current.users.find((u) => u.id === 'u_ali')?.title).toBe('Facility manager');
    expect(screen.getByText(org.code)).toBeOnTheScreen();
    // The draft is gone once the organization exists.
    expect(await readJson(storageKeys.onboarding('u_ali', 'first'))).toBeNull();

    await fireEvent.press(screen.getByTestId('onboarding-open'));
    expect(await screen.findByTestId('home-screen')).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/home');
    // The creator is the admin: desk layout with Team and Reports.
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Team' })).toBeOnTheScreen());
    expect(screen.getByRole('tab', { name: 'Reports' })).toBeOnTheScreen();
  });
});
