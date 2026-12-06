import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { api } from '@/api';
import { db } from '@/mocks/db';
import { useGateStore } from '@/offline/gateList';
import { flushQueue, useQueueStore } from '@/offline/queue';

import { restartApp, signedInDevice, startApp } from '../../../../test/app';
import { setOnline } from '../../../../test/network';
import { setCameraPermission, showQr } from '../../../../test/nativeMocks';

const visit = (id: string) => db.current.visits.find((v) => v.id === id)!;
const pass = (visitId: string) => db.current.passes.find((p) => p.visitId === visitId)!;

async function scanQr(token: string) {
  await screen.findByTestId('scan-camera');
  await act(async () => {
    expect(showQr(token)).toBe(true);
  });
  return screen.findByTestId('scan-result');
}

async function typeCode(code: string) {
  await fireEvent.press(await screen.findByTestId('scan-manual'));
  await fireEvent.changeText(await screen.findByTestId('scan-code'), code);
  await fireEvent.press(screen.getByTestId('scan-code-submit'));
  return screen.findByTestId('scan-result');
}

const title = () => screen.getByTestId('scan-result-title');
const body = () => screen.getByTestId('scan-result-body');

beforeEach(() => setCameraPermission('granted'));

describe('scan a gate pass', () => {
  it('scans a valid pass, shows the visitor and host, and checks in at the guard’s gate', async () => {
    await signedInDevice('imran.shah');
    await startApp('/scan');
    expect(await screen.findByText('Point the camera at the visitor’s QR pass')).toBeOnTheScreen();
    await scanQr('qr.v_sana.signed');
    expect(screen.getByTestId('scan-result-valid')).toBeOnTheScreen();
    expect(title()).toHaveTextContent('Valid pass');
    expect(screen.getByTestId('scan-visitor')).toHaveTextContent('Sana Malik');
    expect(screen.getByText('Hamza Ali')).toBeOnTheScreen();
    expect(screen.getByText('VP-0472')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('scan-confirm'));
    expect(await screen.findByTestId('scan-done')).toHaveTextContent('Sana Malik checked in');
    expect(visit('v_sana')).toMatchObject({ status: 'on_site', inGate: 'site_main' });
    expect(screen.queryByTestId('scan-confirm')).toBeNull();

    // The next scan of the same pass offers check-out.
    await fireEvent.press(screen.getByTestId('scan-again'));
    await scanQr('qr.v_sana.signed');
    expect(body()).toHaveTextContent('Sana Malik is on site. Check them out now.');
    expect(screen.getByTestId('scan-confirm')).toHaveTextContent('Check out Sana Malik');
  });

  it('looks a pass up by its one-time code, which stops working after the check-in', async () => {
    await signedInDevice('imran.shah');
    await startApp('/scan');
    await typeCode(pass('v_sana').oneTimeCode);
    expect(title()).toHaveTextContent('Valid pass');
    await fireEvent.press(screen.getByTestId('scan-confirm'));
    await screen.findByTestId('scan-done');
    await fireEvent.press(screen.getByTestId('scan-again'));
    await typeCode(pass('v_sana').oneTimeCode);
    expect(title()).toHaveTextContent('Pass already used');
  });

  it.each([
    ['expired', () => (pass('v_sana').validTo = new Date(Date.now() - 60_000).toISOString()), 'Pass expired', /This pass ended .* Ask the host/],
    ['not yet valid', () => (pass('v_sana').validFrom = new Date(Date.now() + 5 * 3_600_000).toISOString()), 'Not valid yet', /valid from/],
    ['blocked (revoked)', () => (pass('v_sana').status = 'revoked'), 'Blocked', 'This pass was revoked. Do not let the visitor in.'],
    ['blocked (watchlist)', () => (visit('v_sana').visitor.name = 'Kashif M.'), 'Blocked', /matches the watchlist/],
    ['used', () => (visit('v_sana').status = 'left'), 'Pass already used', 'This visit is over. A new visit needs a new pass.'],
  ])('shows a clear %s result with no check-in button', async (_name, arrange, heading, text) => {
    arrange();
    await signedInDevice('imran.shah');
    // signedInDevice resets the database: arrange again on the fresh one.
    arrange();
    await startApp('/scan');
    await scanQr('qr.v_sana.signed');
    expect(title()).toHaveTextContent(heading);
    expect(body()).toHaveTextContent(text);
    expect(screen.queryByTestId('scan-confirm')).toBeNull();
  });

  it('tells a guard at another gate where the visitor should go', async () => {
    await signedInDevice('kamran.butt');
    await startApp('/scan');
    await scanQr('qr.v_sana.signed');
    expect(title()).toHaveTextContent('Wrong site');
    expect(body()).toHaveTextContent('This pass is for Main Gate. Send the visitor to that gate.');
  });

  it('says when a code is not a pass of this organization', async () => {
    await signedInDevice('imran.shah');
    await startApp('/scan');
    await scanQr('https://example.com/not-a-pass');
    expect(title()).toHaveTextContent('Pass not found');
    expect(body()).toHaveTextContent(/This is not a pass of Crescent Tech Park/);
  });

  it('works without the camera: explains why and keeps manual entry', async () => {
    setCameraPermission('denied', false);
    await signedInDevice('imran.shah');
    await startApp('/scan');
    expect(await screen.findByTestId('scan-camera-blocked')).toHaveTextContent(/Camera access is needed/);
    expect(screen.getByTestId('scan-open-settings')).toBeOnTheScreen();
    expect(screen.queryByTestId('scan-camera')).toBeNull();
    await typeCode('VP-0472');
    expect(title()).toHaveTextContent('Valid pass');
  });

  it('opens from the guard’s center button and closes back home', async () => {
    await signedInDevice('imran.shah');
    await startApp('/home');
    await screen.findByTestId('home-on-site');
    expect(screen.getByTestId('tab-center')).toHaveProp('accessibilityLabel', 'Scan pass');
    await fireEvent.press(screen.getByTestId('tab-center'));
    expect(await screen.findByTestId('scan-screen')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(await screen.findByTestId('home-on-site')).toBeOnTheScreen();
  });
});

describe('scan offline (rule 4, PRD section 10)', () => {
  it('checks the pass against the saved gate list, queues the check-in and syncs it later', async () => {
    await signedInDevice('imran.shah');
    const app = await startApp('/scan');
    // Online at the scan screen: the gate list is saved on the phone.
    await waitFor(() => expect(Object.keys(useGateStore.getState().lists)).toHaveLength(1));

    // The connection drops; the app restarts: the list is read back from SQLite.
    setOnline(false);
    await restartApp(app, '/scan');
    expect(await screen.findByTestId('scan-offline')).toHaveTextContent(/Offline: passes are checked against the gate list/);
    const scanSpy = jest.spyOn(api.passes, 'scan');
    await scanQr('qr.v_sana.signed');
    expect(scanSpy).not.toHaveBeenCalled();
    expect(title()).toHaveTextContent('Valid pass');
    expect(screen.getByTestId('scan-checked-offline')).toHaveTextContent(/Checked on this phone against the gate list/);

    await fireEvent.press(screen.getByTestId('scan-confirm'));
    expect(await screen.findByTestId('scan-queued')).toHaveTextContent('Saved for Sana Malik. It syncs when you are back online.');
    expect(useQueueStore.getState().items).toMatchObject([{ kind: 'checkIn', visitId: 'v_sana', status: 'pending' }]);
    expect(visit('v_sana').status).toBe('expected');

    // Scanned again on this phone: it knows the visitor is in.
    await fireEvent.press(screen.getByTestId('scan-again'));
    await scanQr('qr.v_sana.signed');
    expect(screen.getByTestId('scan-confirm')).toHaveTextContent('Check out Sana Malik');

    setOnline(true);
    await act(() => flushQueue());
    expect(useQueueStore.getState().items).toEqual([]);
    expect(visit('v_sana').status).toBe('on_site');
    scanSpy.mockRestore();
  });

  it('refuses one-time codes offline and explains a missing gate list', async () => {
    await signedInDevice('imran.shah');
    setOnline(false);
    await startApp('/scan');
    expect(await screen.findByTestId('scan-offline')).toHaveTextContent(/no gate list yet/);
    await typeCode('482102');
    expect(title()).toHaveTextContent('Connection needed');
    expect(body()).toHaveTextContent('One-time codes are checked online. Offline, type the pass number (VP-0472).');
    await fireEvent.press(screen.getByTestId('scan-again'));
    await typeCode('VP-0472');
    expect(title()).toHaveTextContent('Cannot check offline');
  });

  it('falls back to the gate list when the connection drops mid-scan', async () => {
    await signedInDevice('imran.shah');
    await startApp('/scan');
    await waitFor(() => expect(Object.keys(useGateStore.getState().lists)).toHaveLength(1));
    const { ApiError } = jest.requireActual<typeof import('@/api')>('@/api');
    jest.spyOn(api.passes, 'scan').mockRejectedValueOnce(new ApiError('network', 'Network request failed', 0));
    await scanQr('qr.v_rina.signed');
    expect(screen.getByTestId('scan-checked-offline')).toBeOnTheScreen();
    expect(screen.getByTestId('scan-confirm')).toHaveTextContent('Check out Rina Sari');
  });
});
