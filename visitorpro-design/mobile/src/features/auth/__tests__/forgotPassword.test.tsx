import { fireEvent, screen } from '@testing-library/react-native';

import { db } from '@/mocks/db';
import { mockLatestResetToken } from '@/mocks/devtools';
import { secureStoreData } from '../../../../test/secureStoreMock';

import { freshDevice, signedInDevice, startApp } from '../../../../test/app';
import { anonymousClient, signInAs } from '../../../../test/mockClient';

const HAMZA_EMAIL = 'hamzaali@example.com';
const resetEmails = (to: string) => db.current.messages.filter((m) => m.to === to && m.channel === 'email');

async function askForLink(email: string) {
  await fireEvent.changeText(await screen.findByTestId('forgot-email'), email);
  await fireEvent.press(screen.getByTestId('forgot-submit'));
}

describe('forgot password (Milestone 8, FR-02)', () => {
  beforeEach(() => freshDevice());

  it('opens from the log-in screen and sends a reset link to the account email', async () => {
    await startApp('/login');
    await fireEvent.changeText(await screen.findByTestId('login-username'), 'HamzaAli@Example.com ');
    await fireEvent.press(screen.getByTestId('login-forgot'));
    expect(await screen.findByText('Enter your username or work email and we will email you a link to reset it.')).toBeOnTheScreen();
    await askForLink('HamzaAli@Example.com ');
    expect(await screen.findByText('Check your inbox')).toBeOnTheScreen();
    expect(screen.getByText(/It expires in 30 minutes/)).toBeOnTheScreen();
    expect(resetEmails(HAMZA_EMAIL)).toHaveLength(1);
    expect(resetEmails(HAMZA_EMAIL)[0]!.text).toMatch(/visitorpro:\/\/reset-password\?token=/);
    await fireEvent.press(screen.getByTestId('forgot-back-login'));
    expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
  });

  it('fills in the username typed on the log-in screen and mails that account', async () => {
    await startApp('/login');
    await fireEvent.changeText(await screen.findByTestId('login-username'), ' Hamza.Ali ');
    await fireEvent.press(screen.getByTestId('login-forgot'));
    expect(await screen.findByTestId('forgot-email')).toHaveDisplayValue('Hamza.Ali');
    await fireEvent.press(screen.getByTestId('forgot-submit'));
    expect(await screen.findByText('Check your inbox')).toBeOnTheScreen();
    expect(resetEmails(HAMZA_EMAIL)).toHaveLength(1);
  });

  it('asks for the username on the log-in screen before opening Forgot password', async () => {
    await startApp('/login');
    await fireEvent.press(await screen.findByTestId('login-forgot'));
    expect(await screen.findByText('Enter your username (or your email) first, then tap Forgot password.')).toBeOnTheScreen();
    expect(screen.queryByTestId('forgot-screen')).toBeNull();
  });

  it('asks for a username or email when the field is empty, and sends nothing', async () => {
    await startApp('/forgot-password');
    await fireEvent.press(await screen.findByTestId('forgot-submit'));
    expect(await screen.findByText('Enter your username or email.')).toBeOnTheScreen();
    expect(screen.queryByText('Check your inbox')).toBeNull();
    expect(db.current.messages).toHaveLength(0);
  });

  it('answers the same for an unknown email, so it cannot be used to find accounts', async () => {
    await startApp('/forgot-password');
    await askForLink('nobody@example.com');
    expect(await screen.findByText('Check your inbox')).toBeOnTheScreen();
    expect(db.current.messages).toHaveLength(0);
    const client = anonymousClient();
    await expect(client.auth.forgotPassword({ username: 'no.such.user' })).resolves.toBeUndefined();
    expect(db.current.messages).toHaveLength(0);
    expect(screen.queryByTestId('forgot-mock-open')).toBeNull();
  });

  it('checks an email (anything with an @) before sending', async () => {
    await startApp('/forgot-password');
    await askForLink('not-an-email@');
    expect(await screen.findByText('Enter a valid email.')).toBeOnTheScreen();
    expect(screen.queryByText('Check your inbox')).toBeNull();
  });

  it('limits how often a link can be asked for', async () => {
    const client = anonymousClient();
    for (let i = 0; i < 3; i++) await client.auth.forgotPassword({ email: HAMZA_EMAIL });
    await expect(client.auth.forgotPassword({ email: HAMZA_EMAIL })).rejects.toMatchObject({ code: 'rate_limited', status: 429 });
    await startApp('/forgot-password');
    await askForLink(HAMZA_EMAIL);
    expect(await screen.findByTestId('forgot-error')).toHaveTextContent('Too many tries. Wait a few minutes and try again.');
  });

  it('the emailed link sets a new password, ends old sessions and unlocks the account', async () => {
    const hamza = db.current.users.find((u) => u.username === 'hamza.ali')!;
    // Hamza is signed in on another phone: the reset ends that session too.
    const oldSession = await signInAs('hamza.ali');
    hamza.lockedUntil = Date.now() + 60_000;
    await startApp('/forgot-password');
    await askForLink(HAMZA_EMAIL);
    await fireEvent.press(await screen.findByTestId('forgot-mock-open'));
    await fireEvent.changeText(await screen.findByTestId('reset-new'), 'new-secret-9');
    await fireEvent.changeText(screen.getByTestId('reset-confirm'), 'new-secret-8');
    await fireEvent.press(screen.getByTestId('reset-submit'));
    expect(await screen.findByText('The passwords do not match.')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId('reset-confirm'), 'new-secret-9');
    await fireEvent.press(screen.getByTestId('reset-submit'));
    expect(await screen.findByText('Password changed. Log in with your new password.')).toBeOnTheScreen();
    expect(await screen.findByTestId('login-screen')).toBeOnTheScreen();
    expect(hamza).toMatchObject({ password: 'new-secret-9', lockedUntil: null });
    await expect(oldSession.me.get()).rejects.toMatchObject({ code: 'unauthorized' });

    await fireEvent.changeText(screen.getByTestId('login-username'), 'hamza.ali');
    await fireEvent.changeText(screen.getByTestId('login-password'), 'new-secret-9');
    await fireEvent.press(screen.getByTestId('login-submit'));
    expect(await screen.findByTestId('home-actions')).toBeOnTheScreen();
  });

  it('a link works once; a used or expired link asks for a new one', async () => {
    const client = anonymousClient();
    await client.auth.forgotPassword({ email: HAMZA_EMAIL });
    const token = mockLatestResetToken(HAMZA_EMAIL)!;
    await client.auth.resetPassword({ token, newPassword: 'first-change-1' });
    await expect(client.auth.resetPassword({ token, newPassword: 'second-change-2' })).rejects.toMatchObject({ code: 'invalid_reset_link' });

    await client.auth.forgotPassword({ email: HAMZA_EMAIL });
    const expired = mockLatestResetToken(HAMZA_EMAIL)!;
    db.current.resetTokens.get(expired)!.expiresAt = Date.now() - 1;
    await startApp(`/reset-password?token=${expired}`);
    await fireEvent.changeText(await screen.findByTestId('reset-new'), 'new-secret-9');
    await fireEvent.changeText(screen.getByTestId('reset-confirm'), 'new-secret-9');
    await fireEvent.press(screen.getByTestId('reset-submit'));
    expect(await screen.findByTestId('reset-error')).toHaveTextContent(/This reset link has expired or was already used\./);
    await fireEvent.press(screen.getByTestId('reset-new-link'));
    expect(await screen.findByTestId('forgot-screen')).toBeOnTheScreen();
    expect(db.current.users.find((u) => u.username === 'hamza.ali')!.password).toBe('first-change-1');
  });

  it('a reset link opened while signed in does not show over the app', async () => {
    await signedInDevice('hamza.ali');
    await startApp('/reset-password?token=abc');
    expect(await screen.findByTestId('home-actions')).toBeOnTheScreen();
    expect(screen.queryByTestId('reset-screen')).toBeNull();
    expect(secureStoreData.size).toBeGreaterThan(0);
  });
});
