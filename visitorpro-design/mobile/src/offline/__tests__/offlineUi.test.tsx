import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import { db } from '@/mocks/db';

import { restartApp, signedInDevice, startApp } from '../../../test/app';
import { setOnline } from '../../../test/network';
import { enqueue, flushQueue, useQueueStore } from '../queue';

const banner = () => screen.findByTestId('sync-banner');
const next = () => fireEvent.press(screen.getByTestId('register-next'));

beforeEach(() => signedInDevice('imran.shah'));

describe('offline check-in and check-out', () => {
  it('queues a check-out offline, shows Waiting to sync everywhere, and syncs when back online', async () => {
    const app = await startApp('/visitors');
    await fireEvent.press(await screen.findByTestId('visitor-row-v_rina'));
    await screen.findByTestId('visit-check-out');
    setOnline(false);
    // The action stays available offline (rule 4).
    await fireEvent.press(screen.getByTestId('visit-check-out'));
    await fireEvent.press(await screen.findByTestId('visit-confirm-check-out'));
    expect(await screen.findByText('Saved for Rina Sari. It syncs when you are back online.')).toBeOnTheScreen();
    expect(await screen.findByTestId('visit-waiting')).toHaveTextContent(/Check-out saved at .* on this phone/);
    expect(screen.queryByTestId('visit-check-out')).toBeNull();
    expect(await banner()).toHaveTextContent('1 waiting to sync');
    expect(db.current.visits.find((v) => v.id === 'v_rina')?.status).toBe('on_site');

    // Back on the list (loaded before the connection dropped): the row carries the badge.
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByTestId('visitor-row-sync-v_rina')).toHaveTextContent('Waiting to sync');

    // Closed and opened again while still offline: the queue is read back from SQLite.
    await restartApp(app, '/home');
    expect(await banner()).toHaveTextContent('1 waiting to sync');

    setOnline(true);
    await act(() => flushQueue());
    await waitFor(() => expect(screen.queryByTestId('sync-banner')).toBeNull());
    expect(db.current.visits.find((v) => v.id === 'v_rina')?.status).toBe('left');
  });

  it('counts every waiting item in the banner', async () => {
    await startApp('/visit/v_sana');
    await screen.findByTestId('visit-check-in');
    setOnline(false);
    await fireEvent.press(screen.getByTestId('visit-check-in'));
    await screen.findByTestId('visit-waiting');
    expect(await banner()).toHaveTextContent('1 waiting to sync');
    // A second action, taken on another screen.
    await act(() =>
      enqueue({ kind: 'checkOut', orgId: 'org_crescent', visitId: 'v_rina', label: 'Rina Sari', payload: { visitId: 'v_rina' }, idempotencyKey: 'k-rina', localAt: new Date().toISOString() }),
    );
    expect(await banner()).toHaveTextContent('2 waiting to sync');
    await fireEvent.press(screen.getByTestId('sync-banner'));
    const list = await screen.findByTestId('sync-list');
    expect(within(list).getByTestId('sync-item-1')).toHaveTextContent(/Sana Malik.*Check-in at/);
    expect(within(list).getByTestId('sync-item-2')).toHaveTextContent(/Rina Sari.*Check-out at/);
  });

  it('shows a rejected item with the server reason, Retry and Discard', async () => {
    db.current.passes.find((p) => p.visitId === 'v_sana')!.status = 'revoked';
    await startApp('/visit/v_sana');
    await screen.findByTestId('visit-check-in');
    setOnline(false);
    await fireEvent.press(screen.getByTestId('visit-check-in'));
    await screen.findByTestId('visit-waiting');

    setOnline(true);
    await act(() => flushQueue());
    expect(await screen.findByText('Check-in of Sana Malik was not accepted: This gate pass was revoked.')).toBeOnTheScreen();
    expect(await screen.findByTestId('visit-sync-failed')).toHaveTextContent(/Check-in could not sync.*This gate pass was revoked\./);
    expect(await banner()).toHaveTextContent('1 could not sync');
    await fireEvent.press(screen.getByTestId('sync-banner'));
    expect(await screen.findByTestId('sync-reason-1')).toHaveTextContent('This gate pass was revoked.');

    // Retry fails again while the pass is revoked; Discard clears it.
    await fireEvent.press(screen.getByTestId('visit-sync-retry'));
    await waitFor(() => expect(useQueueStore.getState().items[0]?.status).toBe('failed'));
    await fireEvent.press(screen.getByTestId('visit-sync-discard'));
    await waitFor(() => expect(screen.queryByTestId('visit-sync-failed')).toBeNull());
    expect(screen.getByTestId('visit-check-in')).toBeOnTheScreen();
  });
});

describe('offline walk-in registration', () => {
  it('saves the visitor and photos on the phone and registers them when back online', async () => {
    await startApp('/register');
    await screen.findByTestId('register-name');
    setOnline(false);
    await fireEvent.changeText(screen.getByTestId('register-name'), 'Zara Ahmed');
    await fireEvent.changeText(screen.getByTestId('register-phone'), '+92 333 4445556');
    await next();
    await fireEvent.press(await screen.findByRole('button', { name: 'Hamza Ali' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Meeting' }));
    await next();
    await fireEvent.changeText(await screen.findByTestId('register-id-number'), '3520233445567');
    await fireEvent.press(screen.getByTestId('capture-id_image'));
    await screen.findByTestId('capture-id_image-done');
    await next();
    // Offline: the pre-check cannot run; the flow goes on and says so.
    expect(await screen.findByText('Visitor photo')).toBeOnTheScreen();
    expect(screen.getByTestId('register-check-skipped')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('capture-visitor_photo'));
    await screen.findByTestId('capture-visitor_photo-done');
    await next();
    await fireEvent.press(await screen.findByRole('checkbox'));
    expect(screen.getByTestId('register-offline-save')).toBeOnTheScreen();
    await next();

    expect(await screen.findByTestId('register-queued')).toHaveTextContent(/Zara Ahmed.*Waiting to sync/);
    expect(await banner()).toHaveTextContent('1 waiting to sync');
    const queued = useQueueStore.getState().items[0]!;
    expect(queued).toMatchObject({ kind: 'register', label: 'Zara Ahmed', status: 'pending' });
    expect(JSON.stringify(queued.payload)).toContain('file:///documents/pending-photos/');
    expect(db.current.visits.some((v) => v.visitor.name === 'Zara Ahmed')).toBe(false);

    setOnline(true);
    await act(() => flushQueue());
    await waitFor(() => expect(screen.queryByTestId('sync-banner')).toBeNull());
    const visit = db.current.visits.find((v) => v.visitor.name === 'Zara Ahmed')!;
    expect(visit.inAt).toBe(queued.localAt);
    expect(visit.idImageKey).toMatch(/^id\//);
    expect(visit.photoKey).toMatch(/^visitor_photo\//);
  });
});

describe('signing out with items not synced (Milestone 8)', () => {
  const queueCheckOut = () =>
    enqueue({ kind: 'checkOut', orgId: 'org_crescent', visitId: 'v_rina', label: 'Rina Sari', payload: { visitId: 'v_rina' }, idempotencyKey: 'signout-key', localAt: new Date().toISOString() });

  it('warns, can sync first, and then signs out', async () => {
    setOnline(false);
    await startApp('/profile');
    await screen.findByTestId('profile-logout');
    await act(() => queueCheckOut());
    await fireEvent.press(await screen.findByTestId('profile-logout'));
    expect(await screen.findByTestId('signout-body')).toHaveTextContent(/1 item\(s\) are still on this phone/);
    expect(screen.getByText('You are offline, so they cannot sync now.')).toBeOnTheScreen();
    expect(screen.getByTestId('signout-sync')).toBeDisabled();

    setOnline(true);
    await act(() => flushQueue());
    await waitFor(() => expect(screen.getByTestId('signout-body')).toHaveTextContent('Everything has synced. You can sign out.'));
    expect(db.current.visits.find((v) => v.id === 'v_rina')?.status).toBe('left');
    await fireEvent.press(screen.getByTestId('signout-anyway'));
    expect(await screen.findByTestId('welcome-screen')).toBeOnTheScreen();
  });

  it('keeps the items for the same member when they sign out anyway', async () => {
    setOnline(false);
    await startApp('/profile');
    await screen.findByTestId('profile-logout');
    await act(() => queueCheckOut());
    await fireEvent.press(await screen.findByTestId('profile-logout'));
    await fireEvent.press(await screen.findByTestId('signout-anyway'));
    await screen.findByTestId('welcome-screen');
    expect(useQueueStore.getState().items).toHaveLength(1);
    expect(screen.queryByTestId('sync-banner')).toBeNull();
  });

  it('signs out at once when nothing waits', async () => {
    await startApp('/profile');
    await fireEvent.press(await screen.findByTestId('profile-logout'));
    expect(await screen.findByTestId('welcome-screen')).toBeOnTheScreen();
  });
});
