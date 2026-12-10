import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { compressPhoto } from '@/lib/photo';
import { db } from '@/mocks/db';

import { CONSENT_POLICY_VERSION } from '../consent';

import { signedInDevice, startApp } from '../../../../test/app';
import { setCameraPermission } from '../../../../test/nativeMocks';

const next = () => fireEvent.press(screen.getByTestId('register-next'));
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

type Visitor = { name?: string; phone?: string; id?: string };

/** Fills the first two steps and the ID number; leaves the app on the ID step. */
async function toIdStep({ name = 'Zara Ahmed', phone = '+92 333 4445556' }: Visitor = {}) {
  await startApp('/register');
  await fireEvent.changeText(await screen.findByTestId('register-name'), name);
  await fireEvent.changeText(screen.getByTestId('register-phone'), phone);
  await next();
  expect(await screen.findByText('Visit details')).toBeOnTheScreen();
  await press('Hamza Ali');
  await press('Meeting');
  await next();
  expect(await screen.findByText('Verify identity')).toBeOnTheScreen();
}

async function enterId(id = '35202-3344556-7', photo = true) {
  await fireEvent.changeText(screen.getByTestId('register-id-number'), id.replace(/-/g, ''));
  if (photo) {
    await fireEvent.press(screen.getByTestId('capture-id_image'));
    expect(await screen.findByTestId('capture-id_image-done')).toBeOnTheScreen();
  }
}

const settings = () => db.current.settings.org_crescent!;
const setPhotoPolicy = (policy: 'off' | 'optional' | 'required') => {
  settings().photoPolicy = policy;
  db.current.orgs.find((o) => o.id === 'org_crescent')!.photoPolicy = policy;
};

beforeEach(async () => {
  await signedInDevice('imran.shah');
  setCameraPermission('granted');
});

describe('walk-in registration', () => {
  it('sends the walk-in their pass on WhatsApp from this phone, like a pre-booking', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    try {
      await toIdStep({ name: 'Omar Farooq', phone: '0333 4445557' });
      await enterId();
      await next();
      await fireEvent.press(await screen.findByTestId('register-skip-photo'));
      await fireEvent.press(await screen.findByRole('checkbox'));
      await next();
      expect(await screen.findByTestId('send-pass')).toHaveTextContent(/To 0333 4445557/);
      await fireEvent.press(screen.getByTestId('send-pass-whatsapp'));
      await waitFor(() => expect(openURL).toHaveBeenCalledTimes(1));
      const url = new URL(openURL.mock.calls[0]![0]);
      expect(`${url.origin}${url.pathname}`).toBe('https://wa.me/923334445557');
      expect(url.searchParams.get('text')).toMatch(/Your visitor pass VP-\d+ .+ give the code \d{6}\./);
      expect(await screen.findByTestId('send-pass-sent')).toHaveTextContent(/^Pass sent by WhatsApp/);
    } finally {
      openURL.mockRestore();
    }
  });

  it('registers a visitor and issues the pass with a QR code', async () => {
    await toIdStep();
    // CNIC format is checked on the ID step.
    await enterId('3520212');
    await next();
    expect(await screen.findByText('Enter the CNIC as 12345-1234567-1')).toBeOnTheScreen();
    await enterId('35202-3344556-7', false);
    expect(screen.getByTestId('register-id-number')).toHaveProp('value', '35202-3344556-7');
    expect(compressPhoto).toHaveBeenCalled();
    await next();

    expect(await screen.findByText('Visitor photo')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('register-skip-photo'));
    expect(await screen.findByText('Privacy and NDA')).toBeOnTheScreen();
    expect(screen.getByTestId('register-next')).toBeDisabled();
    expect(screen.getByTestId('register-consent-version')).toHaveTextContent(`Policy version ${CONSENT_POLICY_VERSION}`);
    await fireEvent.press(screen.getByRole('checkbox'));
    await next();

    expect(await screen.findByTestId('pass-screen')).toBeOnTheScreen();
    expect(screen.getByTestId('pass-qr')).toBeOnTheScreen();
    const visit = db.current.visits.find((v) => v.visitor.name === 'Zara Ahmed')!;
    expect(visit).toMatchObject({ status: 'on_site', hostName: 'Hamza Ali', purpose: 'Meeting', photoKey: null });
    expect(visit.idImageKey).toMatch(/^id\//);
    expect(visit.consentAt).not.toBeNull();
    // PRD section 9: the acceptance is stored with the policy version (and never returned by the API).
    expect(visit.consentVersion).toBe(CONSENT_POLICY_VERSION);
    expect(screen.getByTestId('pass-number')).toHaveTextContent(db.current.passes.find((p) => p.visitId === visit.id)!.number);

    await fireEvent.press(screen.getByTestId('pass-done'));
    expect(await screen.findByTestId('visit-name')).toHaveTextContent('Zara Ahmed');
  });

  it('warns on a duplicate (same phone) and lets the user continue', async () => {
    await toIdStep({ name: 'Rina S.', phone: '+92 300 1110001' });
    await enterId();
    await next();
    expect(await screen.findByTestId('register-duplicate')).toHaveTextContent(/Possible duplicate: 1 visitor/);
    expect(screen.getByTestId('visitor-row-v_rina')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('register-duplicate-continue'));
    expect(await screen.findByText('Visitor photo')).toBeOnTheScreen();
  });

  it('warns on a duplicate ID number', async () => {
    await toIdStep({ name: 'Someone Else', phone: '+92 345 0000009' });
    await enterId('35202-1234482-1');
    await next();
    expect(await screen.findByTestId('register-duplicate')).toBeOnTheScreen();
  });

  it('blocks a watchlist match; a guard may let them in with a note, which is logged', async () => {
    await toIdStep({ name: 'Kashif M.' });
    await enterId();
    await next();
    expect(await screen.findByTestId('register-watchlist')).toHaveTextContent(/Repeated trespass|watchlist/i);
    expect(screen.getByTestId('register-override')).toBeDisabled();
    await fireEvent.changeText(screen.getByTestId('register-override-note'), 'Cleared by the security head');
    await fireEvent.press(screen.getByTestId('register-override'));
    expect(await screen.findByTestId('register-override-active')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('register-skip-photo'));
    await fireEvent.press(await screen.findByRole('checkbox'));
    await next();
    expect(await screen.findByTestId('pass-screen')).toBeOnTheScreen();
    const log = db.current.audit.find((a) => a.action === 'watchlist.override');
    expect(log?.summary).toBe('Imran let Kashif M. in despite a watchlist match: Cleared by the security head');
  });

  it('gives staff no override: the match stays blocked', async () => {
    await signedInDevice('hamza.ali');
    await toIdStep({ name: 'Visitor', phone: '+92 345 0000002' });
    await enterId('35202-9988552-1');
    await next();
    expect(await screen.findByTestId('register-watchlist')).toHaveTextContent(/Failed ID check/);
    expect(screen.queryByTestId('register-override')).toBeNull();
    expect(screen.getByText('Ask security or an admin to review this visitor.')).toBeOnTheScreen();
    expect(screen.queryByTestId('register-next')).toBeNull();
  });
});

describe('camera permission and photo policy', () => {
  it('shows a settings screen when the camera is denied, and stops when the ID policy needs a photo', async () => {
    setCameraPermission('denied', false);
    await toIdStep();
    expect(await screen.findByTestId('camera-denied')).toHaveTextContent(/Camera access is off/);
    expect(screen.getByTestId('camera-settings')).toBeOnTheScreen();
    expect(screen.getByTestId('camera-blocked')).toBeOnTheScreen();
    await enterId('35202-3344556-7', false);
    expect(screen.getByTestId('register-next')).toBeDisabled();
  });

  it('still registers without a camera when the ID policy allows it', async () => {
    setCameraPermission('denied', false);
    settings().requireIdScan = false;
    await toIdStep();
    expect(await screen.findByTestId('camera-optional')).toBeOnTheScreen();
    await next();
    expect(await screen.findByText('Visitor photo')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('register-skip-photo'));
    await fireEvent.press(await screen.findByRole('checkbox'));
    await next();
    expect(await screen.findByTestId('pass-screen')).toBeOnTheScreen();
    expect(db.current.visits.find((v) => v.visitor.name === 'Zara Ahmed')?.idNumberFull).toBeNull();
  });

  it('asks for the camera before using it', async () => {
    setCameraPermission('undetermined');
    await toIdStep();
    expect(await screen.findByTestId('camera-ask')).toBeOnTheScreen();
    setCameraPermission('granted');
    await fireEvent.press(screen.getByTestId('camera-allow'));
    expect(await screen.findByTestId('capture-id_image')).toBeOnTheScreen();
  });

  it('skips the photo step when the policy is off', async () => {
    setPhotoPolicy('off');
    await toIdStep();
    expect(screen.getByText('3/4')).toBeOnTheScreen();
    await enterId();
    await next();
    expect(await screen.findByText('Privacy and NDA')).toBeOnTheScreen();
  });

  it('requires the visitor photo when the policy says so', async () => {
    setPhotoPolicy('required');
    await toIdStep();
    await enterId();
    await next();
    expect(await screen.findByText('Visitor photo')).toBeOnTheScreen();
    expect(screen.queryByTestId('register-skip-photo')).toBeNull();
    expect(screen.getByTestId('register-next')).toBeDisabled();
    await fireEvent.press(screen.getByTestId('capture-visitor_photo'));
    await waitFor(() => expect(screen.getByTestId('register-next')).not.toBeDisabled());
    await next();
    await fireEvent.press(await screen.findByRole('checkbox'));
    await next();
    expect(await screen.findByTestId('pass-screen')).toBeOnTheScreen();
    expect(db.current.visits.find((v) => v.visitor.name === 'Zara Ahmed')?.photoKey).toMatch(/^visitor_photo\//);
  });
});
