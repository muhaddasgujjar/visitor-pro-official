import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import * as Sharing from 'expo-sharing';

import { db } from '@/mocks/db';
import { flushQueue, useQueueStore } from '@/offline/queue';

import { restartApp, signedInDevice, startApp } from '../../../../test/app';
import { writtenFiles } from '../../../../test/fileSystemMock';
import { signInAs } from '../../../../test/mockClient';
import { setOnline } from '../../../../test/network';

const startAsGuard = async () => (await signInAs('imran.shah')).emergency.start();

describe('emergency roll call', () => {
  it('a guard starts it from Home after confirming, and sees everyone on site', async () => {
    await signedInDevice('imran.shah');
    await startApp('/home');
    await fireEvent.press(await screen.findByTestId('home-emergency'));
    const sheet = await screen.findByTestId('emergency-start-sheet');
    expect(db.current.emergencies).toHaveLength(0);
    await fireEvent.press(within(sheet).getByTestId('emergency-start-confirm'));
    expect(await screen.findByTestId('emergency-count')).toHaveTextContent('0 of 3 accounted for');
    expect(screen.getByTestId('emergency-hero')).toHaveTextContent(/Started by Imran Shah/);
    const roll = screen.getByTestId('roll-call');
    for (const name of ['Bilal Ahmed', 'Rina Sari', 'Usman Tariq']) expect(within(roll).getByText(name)).toBeOnTheScreen();
    expect(screen.getByTestId('emergency-synced')).toHaveTextContent(/^Updated /);
    expect(db.current.emergencies).toHaveLength(1);
    expect(db.current.audit[0]?.action).toBe('emergency.start');
    // Guards alert security but do not end it.
    expect(screen.getByTestId('emergency-alert-security')).toBeOnTheScreen();
    expect(screen.queryByTestId('emergency-end')).toBeNull();
  });

  it('shows the red banner on every screen for everyone while it is on, and it opens the roll call', async () => {
    await signedInDevice('hamza.ali');
    await startAsGuard();
    const app = await startApp('/visitors');
    expect(await screen.findByTestId('emergency-banner')).toHaveTextContent(/Emergency in progress.*0 of 3 accounted for/);
    await restartApp(app, '/passes');
    expect(await screen.findByTestId('emergency-banner')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('emergency-banner'));
    expect(await screen.findByTestId('emergency-count')).toBeOnTheScreen();
    // Not on the roll call itself.
    expect(screen.queryByTestId('emergency-banner')).toBeNull();
  });

  it('marks a person safe with who and when, live', async () => {
    await signedInDevice('hamza.ali');
    await startAsGuard();
    await startApp('/emergency');
    await fireEvent.press(await screen.findByTestId('roll-toggle-v_rina'));
    expect(await screen.findByTestId('roll-marked-v_rina')).toHaveTextContent(/^Marked safe by Hamza Ali at /);
    expect(screen.getByTestId('emergency-count')).toHaveTextContent('1 of 3 accounted for');
    expect(screen.getByRole('button', { name: 'Mark Rina Sari not yet accounted for' })).toBeOnTheScreen();
    const ev = db.current.emergencies[0]!;
    expect(ev.safe.v_rina).toMatchObject({ safe: true, byName: 'Hamza Ali' });
  });

  it('keeps working offline from the last synced list: marks are queued, survive a restart and sync later', async () => {
    await signedInDevice('hamza.ali');
    const { eventId } = await startAsGuard();
    const app = await startApp('/emergency');
    await screen.findByTestId('roll-toggle-v_bilal');
    setOnline(false);
    const offlineApp = await restartApp(app, '/emergency');
    expect(await screen.findByTestId('emergency-synced', {}, { timeout: 4000 })).toHaveTextContent(/Offline. Showing the list synced at/);
    await fireEvent.press(screen.getByTestId('roll-toggle-v_bilal'));
    expect(await screen.findByTestId('roll-waiting-v_bilal')).toHaveTextContent('Waiting to sync');
    expect(screen.getByTestId('emergency-count')).toHaveTextContent('1 of 3 accounted for');
    expect(useQueueStore.getState().items).toEqual([expect.objectContaining({ kind: 'markSafe', label: 'Bilal Ahmed', payload: { eventId, visitId: 'v_bilal', safe: true } })]);
    expect(db.current.emergencies[0]!.safe.v_bilal).toBeUndefined();
    const markedAt = useQueueStore.getState().items[0]!.localAt;

    // The phone restarts, still offline: the list and the waiting mark are still there.
    await restartApp(offlineApp, '/emergency');
    expect(await screen.findByTestId('roll-waiting-v_bilal', {}, { timeout: 4000 })).toBeOnTheScreen();

    setOnline(true);
    await act(() => flushQueue());
    expect(db.current.emergencies[0]!.safe.v_bilal).toEqual({ safe: true, byName: 'Hamza Ali', at: markedAt });
    await waitFor(() => expect(screen.queryByTestId('roll-waiting-v_bilal')).toBeNull());
  });

  it('a mark that syncs after the emergency ended is refused, not applied', async () => {
    await signedInDevice('hamza.ali');
    await startAsGuard();
    const app = await startApp('/emergency');
    await screen.findByTestId('roll-toggle-v_bilal');
    setOnline(false);
    await restartApp(app, '/emergency');
    await fireEvent.press(await screen.findByTestId('roll-toggle-v_bilal', {}, { timeout: 4000 }));
    await screen.findByTestId('roll-waiting-v_bilal');
    // Meanwhile the admin ends the emergency from another phone (the mock network is shared).
    setOnline(true);
    await (await signInAs('sara.qureshi')).emergency.end();
    await act(() => flushQueue());
    expect(useQueueStore.getState().items).toEqual([expect.objectContaining({ kind: 'markSafe', status: 'failed', errorCode: 'emergency_ended' })]);
    expect(db.current.emergencies[0]!.safe.v_bilal).toBeUndefined();
  });

  it('exports the list as a CSV file through the share sheet', async () => {
    await signedInDevice('hamza.ali');
    await startAsGuard();
    await startApp('/emergency');
    await fireEvent.press(await screen.findByTestId('roll-toggle-v_usman'));
    await screen.findByTestId('roll-marked-v_usman');
    await fireEvent.press(screen.getByTestId('emergency-export'));
    await waitFor(() => expect(Sharing.shareAsync).toHaveBeenCalled());
    const [uri, options] = (Sharing.shareAsync as jest.Mock).mock.calls.at(-1)!;
    expect(uri).toMatch(/^file:\/\/\/cache\/roll-call-\d{4}-\d{2}-\d{2}-\d{4}\.csv$/);
    expect(options).toMatchObject({ mimeType: 'text/csv' });
    const lines = writtenFiles.get(uri)!.trim().split('\r\n');
    expect(lines[0]).toBe('Name,Company,Host,Status,Marked by,Marked at');
    expect(lines).toHaveLength(4);
    expect(lines.find((l) => l.startsWith('Usman Tariq'))).toMatch(/^Usman Tariq,[^,]*,[^,]*,Safe,Hamza Ali,\d{4}-\d{2}-\d{2}T/);
    expect(lines.find((l) => l.startsWith('Rina Sari'))).toMatch(/,Not yet,,$/);
  });

  it('alerts security, and the admin ends it with a summary', async () => {
    await signedInDevice('sara.qureshi');
    const { eventId } = await startAsGuard();
    const guard = await signInAs('imran.shah');
    await guard.emergency.markSafe({ eventId, visitId: 'v_rina', safe: true });
    await startApp('/emergency');
    await fireEvent.press(await screen.findByTestId('emergency-alert-security'));
    await waitFor(() => expect(db.current.alerts[0]?.title).toBe('Security alerted'));
    await fireEvent.press(screen.getByTestId('emergency-end'));
    const sheet = await screen.findByTestId('emergency-end-sheet');
    expect(sheet).toHaveTextContent(/2 people are not accounted for yet/);
    await fireEvent.press(within(sheet).getByTestId('emergency-end-confirm'));
    expect(await screen.findByTestId('summary-count')).toHaveTextContent('1 of 3 accounted for');
    expect(screen.getByTestId('emergency-summary')).toHaveTextContent(/Ended by Sara Qureshi at .* · lasted \d+ min/);
    const missing = screen.getByTestId('summary-missing');
    expect(missing).toHaveTextContent(/Bilal Ahmed/);
    expect(missing).toHaveTextContent(/Usman Tariq/);
    expect(db.current.emergencies[0]!.endedAt).not.toBeNull();
    expect(db.current.audit[0]?.summary).toMatch(/ended emergency roll call: 1 of 3 accounted for/);
    await fireEvent.press(screen.getByTestId('summary-done'));
    expect(await screen.findByTestId('home-screen')).toBeOnTheScreen();
    expect(screen.queryByTestId('emergency-banner')).toBeNull();
  });

  it('shows the empty state when no emergency is on', async () => {
    await signedInDevice('hamza.ali');
    await startApp('/emergency');
    expect(await screen.findByText('No emergency in progress')).toBeOnTheScreen();
    expect(screen.queryByTestId('emergency-start')).toBeNull();
  });
});

describe('emergency permissions', () => {
  it('staff cannot start it (no Home card), but can mark people safe; only admins end it', async () => {
    await signedInDevice('hamza.ali');
    const app = await startApp('/home');
    await screen.findByTestId('home-actions');
    expect(screen.queryByTestId('home-emergency')).toBeNull();
    await startAsGuard();
    await restartApp(app, '/emergency');
    expect(await screen.findByTestId('roll-toggle-v_rina')).toBeEnabled();
    expect(screen.queryByTestId('emergency-end')).toBeNull();
  });

  it('admins can start and end it, and see it in Profile', async () => {
    await signedInDevice('sara.qureshi');
    const app = await startApp('/profile');
    await fireEvent.press(await screen.findByTestId('profile-emergency'));
    await fireEvent.press(await screen.findByTestId('emergency-start'));
    await fireEvent.press(within(await screen.findByTestId('emergency-start-sheet')).getByTestId('emergency-start-confirm'));
    expect(await screen.findByTestId('emergency-end')).toBeOnTheScreen();
    await restartApp(app, '/home');
    await screen.findByTestId('home-actions');
    // While it is on, Home shows the banner instead of the start card.
    expect(screen.queryByTestId('home-emergency')).toBeNull();
    expect(await screen.findByTestId('emergency-banner')).toBeOnTheScreen();
  });
});
