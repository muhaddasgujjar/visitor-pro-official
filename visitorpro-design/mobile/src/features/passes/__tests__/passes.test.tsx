import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { Share } from 'react-native';

import { db } from '@/mocks/db';

import { signedInDevice, startApp } from '../../../../test/app';
import { setOnline } from '../../../../test/network';

beforeEach(() => signedInDevice('hamza.ali'));

describe('gate passes', () => {
  it('lists active passes first, with counts per status, and filters and searches', async () => {
    await startApp('/home');
    await fireEvent.press(await screen.findByRole('button', { name: 'Passes' }));
    const list = await screen.findByTestId('passes-list');
    expect(await within(list).findByTestId('pass-row-p_v_sana')).toHaveTextContent(/Sana Malik.*VP-0472.*Active/);
    expect(screen.getByRole('button', { name: 'Active · 1' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Expired · 1' })).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Expired · 1' }));
    expect(await screen.findByTestId('pass-row-p_v_bilal')).toHaveTextContent(/Bilal Ahmed.*Expired/);
    expect(screen.queryByTestId('pass-row-p_v_sana')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Revoked · 0' }));
    expect(await screen.findByText('No Revoked passes')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: /^All/ }));
    await fireEvent.changeText(screen.getByTestId('passes-search'), 'zzz');
    expect(await screen.findByText('No pass matches “zzz”')).toBeOnTheScreen();
  });

  it('shows an active pass with its QR and lets the member share the details, not the token', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await startApp('/pass/p_v_sana');
    expect(await screen.findByTestId('pass-qr')).toHaveProp('accessibilityLabel', 'QR code for pass VP-0472');
    expect(screen.getByTestId('pass-status-active')).toBeOnTheScreen();
    expect(screen.getByText('Interview')).toBeOnTheScreen();
    expect(screen.getByText('Main Gate')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('pass-share'));
    const message = share.mock.calls[0]![0].message!;
    expect(message).toMatch(/VP-0472 for Sana Malik/);
    expect(message).not.toContain('qr.v_sana.signed');
    share.mockRestore();
  });

  it('hides the QR of a pass that can no longer be used', async () => {
    db.current.passes.find((p) => p.id === 'p_v_sana')!.status = 'revoked';
    await startApp('/pass/p_v_sana');
    expect(await screen.findByTestId('pass-not-usable')).toHaveTextContent('This pass was revoked. It will not open the gate.');
    expect(screen.queryByTestId('pass-qr')).toBeNull();
    expect(screen.queryByTestId('pass-share')).toBeNull();
    await fireEvent.press(screen.getByTestId('pass-open-visit'));
    expect(await screen.findByTestId('visit-name')).toHaveTextContent('Sana Malik');
  });

  it('shows the error and offline states', async () => {
    await startApp('/pass/p_missing');
    expect(await screen.findByTestId('state-error')).toHaveTextContent(/We could not find that record/);
    setOnline(false);
    await startApp('/passes');
    await waitFor(() => expect(screen.getByTestId('state-offline')).toBeOnTheScreen());
  });
});
