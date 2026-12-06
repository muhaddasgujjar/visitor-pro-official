import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import * as Sharing from 'expo-sharing';

import { db } from '@/mocks/db';

import { signedInDevice, startApp } from '../../../../test/app';
import { writtenFiles } from '../../../../test/fileSystemMock';
import { auditTime } from '../format';

describe('audit log (admin)', () => {
  beforeEach(() => signedInDevice('sara.qureshi'));

  it('opens from the Home manage grid and lists every entry, newest first', async () => {
    await startApp('/home');
    await fireEvent.press(await screen.findByTestId('home-manage-audit'));
    const list = await screen.findByTestId('audit-list');
    expect(within(list).getByText('Imran viewed the ID of Bilal Ahmed')).toBeOnTheScreen();
    expect(within(list).getByText('Sara set ID image retention to 90 days')).toBeOnTheScreen();
    expect(screen.getByTestId('audit-a_3')).toHaveTextContent(/Hamza issued pass VP-0471 to Rina Sari.*Passes/);
  });

  it('filters by kind', async () => {
    await startApp('/audit');
    await screen.findByTestId('audit-list');
    await fireEvent.press(screen.getByRole('button', { name: 'ID access' }));
    expect(await screen.findByText('Imran viewed the ID of Bilal Ahmed')).toBeOnTheScreen();
    expect(screen.queryByText('Sara set ID image retention to 90 days')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Admin' }));
    expect(await screen.findByText('Sara set ID image retention to 90 days')).toBeOnTheScreen();
    expect(screen.queryByText('Imran viewed the ID of Bilal Ahmed')).toBeNull();
  });

  it('pages through a long log', async () => {
    for (let i = 0; i < 40; i++) {
      db.current.audit.push({ ...db.current.audit[0]!, id: `a_old_${i}`, summary: `Old entry ${i}`, at: new Date(Date.now() - (i + 2) * 86_400_000).toISOString() });
    }
    await startApp('/audit');
    await screen.findByTestId('audit-list');
    expect(screen.queryByText('Old entry 39')).toBeNull();
    await fireEvent.press(screen.getByTestId('audit-more'));
    expect(await screen.findByText('Old entry 39')).toBeOnTheScreen();
  });

  it('exports the filtered log as CSV through the share sheet', async () => {
    await startApp('/audit');
    await screen.findByTestId('audit-list');
    await fireEvent.press(screen.getByRole('button', { name: 'Passes' }));
    expect(await screen.findByText('Hamza issued pass VP-0471 to Rina Sari')).toBeOnTheScreen();
    expect(screen.queryByText('Imran viewed the ID of Bilal Ahmed')).toBeNull();
    await fireEvent.press(screen.getByTestId('audit-export'));
    await waitFor(() => expect(Sharing.shareAsync).toHaveBeenCalled());
    const [uri, options] = (Sharing.shareAsync as jest.Mock).mock.calls.at(-1)!;
    expect(uri).toMatch(/audit-log-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(options).toMatchObject({ mimeType: 'text/csv' });
    const csv = writtenFiles.get(uri)!;
    expect(csv).toContain('Hamza issued pass VP-0471 to Rina Sari');
    expect(csv).not.toContain('Imran viewed the ID');
    expect(await screen.findByText('Audit log exported')).toBeOnTheScreen();
  });

  it('is not open to staff', async () => {
    await signedInDevice('hamza.ali');
    await startApp('/audit');
    expect(await screen.findByText('Your role cannot open this screen')).toBeOnTheScreen();
    expect(screen.queryByTestId('audit-export')).toBeNull();
  });

  it('shows the time today, "Yesterday", or the date', () => {
    const now = new Date(2026, 11, 6, 15, 0);
    expect(auditTime(new Date(2026, 11, 5, 9, 0).toISOString(), now)).toBe('Yesterday');
    expect(auditTime(new Date(2026, 11, 6, 9, 5).toISOString(), now)).toMatch(/9:05/);
    expect(auditTime(new Date(2026, 10, 20, 9, 0).toISOString(), now)).toMatch(/20/);
  });
});
