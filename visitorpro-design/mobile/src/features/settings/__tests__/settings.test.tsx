import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { db } from '@/mocks/db';

import { restartApp, signedInDevice, startApp } from '../../../../test/app';
import { setOnline } from '../../../../test/network';

const settings = () => db.current.settings.org_crescent!;

describe('workspace settings (admin)', () => {
  beforeEach(() => signedInDevice('sara.qureshi'));

  it('opens from the Home manage grid with the six switches and the retention', async () => {
    await startApp('/home');
    await fireEvent.press(await screen.findByTestId('home-manage-settings'));
    expect(await screen.findByTestId('settings-flags')).toBeOnTheScreen();
    for (const name of ['Require ID scan', 'Require visitor photo', 'Host approval', 'Privacy consent and NDA', 'Overstay alerts', 'Watchlist screening']) {
      expect(screen.getByRole('switch', { name })).toBeChecked();
    }
    expect(screen.getByRole('button', { name: '90 days' })).toBeSelected();
  });

  it('turns a policy off and on, each change audited', async () => {
    await startApp('/settings');
    await fireEvent.press(await screen.findByRole('switch', { name: 'Watchlist screening' }));
    expect(await screen.findByText('Watchlist screening turned off')).toBeOnTheScreen();
    expect(settings().watchlistScreening).toBe(false);
    expect(db.current.audit[0]).toMatchObject({ action: 'settings.policy', summary: 'Sara turned off Watchlist screening' });
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Watchlist screening' })).not.toBeChecked());
    await fireEvent.press(screen.getByRole('switch', { name: 'Watchlist screening' }));
    await waitFor(() => expect(settings().watchlistScreening).toBe(true));
  });

  it('asks before shortening the retention, not before lengthening it', async () => {
    await startApp('/settings');
    await fireEvent.press(await screen.findByRole('button', { name: '30 days' }));
    expect(await screen.findByTestId('settings-shorter')).toHaveTextContent(/older than 30 days are deleted/);
    expect(settings().retentionDays).toBe(90);
    await fireEvent.press(screen.getByTestId('settings-shorter-confirm'));
    expect(await screen.findByText('ID images are kept for 30 days')).toBeOnTheScreen();
    expect(settings().retentionDays).toBe(30);
    expect(db.current.audit[0]).toMatchObject({ action: 'settings.retention', summary: 'Sara set ID image retention to 30 days' });

    await fireEvent.press(screen.getByRole('button', { name: '365 days' }));
    expect(await screen.findByText('ID images are kept for 365 days')).toBeOnTheScreen();
    expect(settings().retentionDays).toBe(365);
  });

  it('switches are off-limits offline', async () => {
    const app = await startApp('/settings');
    await screen.findByTestId('settings-flags');
    setOnline(false);
    await restartApp(app, '/settings');
    expect(await screen.findByText('Settings need a connection to change.', {}, { timeout: 4000 })).toBeOnTheScreen();
  });

  it('is not open to guards', async () => {
    await signedInDevice('imran.shah');
    await startApp('/settings');
    expect(await screen.findByText('Your role cannot open this screen')).toBeOnTheScreen();
  });
});
