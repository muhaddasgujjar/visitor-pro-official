import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { db } from '@/mocks/db';

import { signedInDevice, startApp } from '../../../../test/app';

describe('reports (admin)', () => {
  beforeEach(() => signedInDevice('sara.qureshi'));

  it('opens from the tab bar with the four tiles and the traffic chart', async () => {
    await startApp('/home');
    await fireEvent.press(await screen.findByRole('tab', { name: 'Reports' }));
    expect(await screen.findByTestId('reports-tile-visitors')).toHaveTextContent(/Total visitors/);
    for (const key of ['checkedIn', 'checkedOut', 'pending']) expect(screen.getByTestId(`reports-tile-${key}`)).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: 'Daily' })).toBeSelected();
    const chart = screen.getByTestId('reports-chart');
    for (const label of ['8a', '12p', '10p']) expect(within(chart).getByText(label)).toBeOnTheScreen();
  });

  it('switches to weekly: seven days, and the change against last week', async () => {
    // Every seed visit from the last week, plus one 9 days ago, so last week has something to compare with.
    const hira = db.current.visits.find((v) => v.id === 'v_hira')!;
    const nineDaysAgo = new Date(Date.now() - 9 * 24 * 3_600_000).toISOString();
    db.current.visits.push({ ...hira, id: 'v_old', inAt: nineDaysAgo, outAt: nineDaysAgo, expectedAt: nineDaysAgo });
    await startApp('/reports');
    await screen.findByTestId('reports-tile-visitors');
    await fireEvent.press(screen.getByRole('tab', { name: 'Weekly' }));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Weekly' })).toBeSelected());
    await waitFor(() => expect(screen.getByTestId('reports-delta-visitors')).toHaveTextContent(/%.* vs last week/));
    await waitFor(() => expect(within(screen.getByTestId('reports-chart')).queryByText('8a')).toBeNull());
  });

  it('exports the report as a PDF through a signed link', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await startApp('/reports');
    await screen.findByTestId('reports-tile-visitors');
    await fireEvent.press(screen.getByRole('tab', { name: 'Monthly' }));
    await fireEvent.press(screen.getByTestId('reports-export'));
    await waitFor(() => expect(open).toHaveBeenCalledWith(expect.stringContaining('monthly.pdf')));
    expect(await screen.findByText('Report opened as PDF')).toBeOnTheScreen();
    open.mockRestore();
  });

  it('staff are sent home from the reports address', async () => {
    await signedInDevice('hamza.ali');
    await startApp('/reports');
    expect(await screen.findByTestId('home-actions')).toBeOnTheScreen();
  });
});
