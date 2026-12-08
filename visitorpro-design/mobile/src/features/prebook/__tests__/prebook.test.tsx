import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { db } from '@/mocks/db';

import { restartApp, signedInDevice, startApp } from '../../../../test/app';
import { setOnline } from '../../../../test/network';

async function fillVisitor(phone = '+92 321 5556667') {
  await fireEvent.changeText(await screen.findByTestId('prebook-name'), 'Nadia Iqbal');
  await fireEvent.changeText(screen.getByTestId('prebook-phone'), phone);
  await fireEvent.press(screen.getByRole('button', { name: 'Meeting' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Tomorrow' }));
  await fireEvent.press(screen.getByRole('button', { name: '10:00' }));
}

let openURL: jest.SpyInstance<Promise<void>, [url: string]>;
beforeEach(() => {
  openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
});
afterEach(() => openURL.mockRestore());

describe('pre-register a visitor', () => {
  it('books tomorrow at 10:00 by WhatsApp and shows the issued pass', async () => {
    await signedInDevice('hamza.ali');
    await startApp('/home');
    await fireEvent.press(await screen.findByTestId('home-action-prebook'));
    await fillVisitor();
    await fireEvent.press(screen.getByTestId('prebook-send'));

    // WhatsApp is sent from this phone: it opens with the visitor's number and the code filled in.
    expect(await screen.findByTestId('prebook-ready')).toHaveTextContent('Pass ready. Send it to Nadia Iqbal on WhatsApp: the message is filled in, just tap Send.');
    await waitFor(() => expect(openURL).toHaveBeenCalledTimes(1));
    const url = new URL(openURL.mock.calls[0]![0]);
    expect(`${url.origin}${url.pathname}`).toBe('https://wa.me/923215556667');
    expect(url.searchParams.get('text')).toMatch(/^Your visitor pass VP-\d+ for .+ give the code \d{6}\.$/);
    expect(screen.getByTestId('pass-qr')).toBeOnTheScreen();
    // Back from WhatsApp without sending: the button opens it again.
    await fireEvent.press(screen.getByTestId('prebook-share'));
    expect(openURL).toHaveBeenCalledTimes(2);
    const visit = db.current.visits.find((v) => v.visitor.name === 'Nadia Iqbal')!;
    const at = new Date(visit.expectedAt!);
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    expect([at.getDate(), at.getHours(), at.getMinutes()]).toEqual([tomorrow.getDate(), 10, 0]);
    expect(visit).toMatchObject({ status: 'expected', hostName: 'Hamza Ali' });

    await fireEvent.press(screen.getByTestId('pass-done'));
    expect(await screen.findByTestId('pass-detail')).toBeOnTheScreen();
    expect(await screen.findByText('WhatsApp')).toBeOnTheScreen();
  });

  it('opens the SMS app with the message for the SMS channel, and says so when it cannot', async () => {
    openURL.mockRejectedValueOnce(new Error('no SMS app'));
    await signedInDevice('hamza.ali');
    await startApp('/prebook');
    await fillVisitor('0321 5556667');
    await fireEvent.press(screen.getByRole('button', { name: 'SMS' }));
    await fireEvent.press(screen.getByTestId('prebook-send'));
    expect(await screen.findByTestId('prebook-ready')).toHaveTextContent(/on SMS:/);
    expect(await screen.findByText('Could not open SMS. Check it is installed, then try again.')).toBeOnTheScreen();
    expect(openURL.mock.calls[0]![0]).toMatch(/^sms:\+923215556667[?&]body=Your%20visitor%20pass/);
  });

  it('needs an email address for the email channel', async () => {
    await signedInDevice('hamza.ali');
    await startApp('/prebook');
    await fillVisitor();
    await fireEvent.press(screen.getByRole('button', { name: 'Email' }));
    await fireEvent.press(screen.getByTestId('prebook-send'));
    expect(await screen.findByText('Enter an email address to send by email.')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId('prebook-email'), 'nadia@pinelabs.pk');
    await fireEvent.press(screen.getByTestId('prebook-send'));
    expect(await screen.findByTestId('prebook-sent')).toHaveTextContent('Invite sent to Nadia Iqbal by Email.');
  });

  it('asks a guard, who is not a host, to pick who the visitor is meeting', async () => {
    await signedInDevice('imran.shah');
    await startApp('/prebook');
    await fillVisitor();
    await fireEvent.press(screen.getByTestId('prebook-send'));
    expect(await screen.findByText('Pick who they are visiting.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Maryam Noor' }));
    await fireEvent.press(screen.getByTestId('prebook-send'));
    expect(await screen.findByTestId('prebook-ready')).toBeOnTheScreen();
    expect(db.current.visits.find((v) => v.visitor.name === 'Nadia Iqbal')?.hostName).toBe('Maryam Noor');
  });

  it('needs a connection to send the invite', async () => {
    await signedInDevice('hamza.ali');
    const app = await startApp('/prebook');
    await screen.findByTestId('prebook-name');
    setOnline(false);
    // The test stand-in for NetInfo does not notify mounted screens: reopen the screen offline.
    await restartApp(app, '/prebook');
    expect(await screen.findByTestId('state-offline')).toBeOnTheScreen();
    // Opened offline, the form waits for its host list: nothing can be sent.
    expect(screen.queryByTestId('prebook-send')).toBeNull();
  });
});
