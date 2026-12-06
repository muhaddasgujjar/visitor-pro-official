import { fireEvent, screen, within } from '@testing-library/react-native';

import { db } from '@/mocks/db';

import { restartApp, signedInDevice, startApp } from '../../../../test/app';
import { setOnline } from '../../../../test/network';
import { declineReason, declineSchema } from '../rules';

describe('visitor requests', () => {
  beforeEach(() => signedInDevice('hamza.ali'));

  it('lists the waiting requests with name, company, purpose, host and time, from the Home card', async () => {
    await startApp('/home');
    await fireEvent.press(await screen.findByTestId('home-requests'));
    const card = await screen.findByTestId('request-rq_nadia');
    expect(card).toHaveTextContent(/Nadia Iqbal.*Pine Labs · Product demo.*Host: Hamza Ali/);
    expect(screen.getByText('3 waiting for a decision')).toBeOnTheScreen();
  });

  it('approves: the card changes in place, the visitor gets the pass and the gate is told', async () => {
    db.current.devices.push({ userId: 'u_imran', token: 'gate-phone', platform: 'android' });
    await startApp('/requests');
    await fireEvent.press(await screen.findByTestId('request-approve-rq_nadia'));
    const outcome = await screen.findByTestId('request-outcome-rq_nadia');
    const r = db.current.requests.find((x) => x.id === 'rq_nadia')!;
    expect(outcome).toHaveTextContent(`Approved by Hamza Ali · pass ${r.passNumber} sent`);
    // The other cards stay; nothing was reloaded away.
    expect(screen.getByTestId('request-approve-rq_farhan')).toBeOnTheScreen();
    expect(db.current.messages.at(-1)).toMatchObject({ to: '+92 300 4440002', text: expect.stringContaining(r.passNumber!) });
    expect(db.current.pushes.find((p) => p.userId === 'u_imran')?.title).toBe('Request approved: Nadia Iqbal');
    expect(db.current.visits.find((v) => v.id === r.visitId)?.status).toBe('expected');
  });

  it('declines only with a reason chip or note, and tells the visitor why', async () => {
    db.current.devices.push({ userId: 'u_imran', token: 'gate-phone', platform: 'android' });
    await startApp('/requests');
    await fireEvent.press(await screen.findByTestId('request-decline-rq_tariq'));
    const sheet = await screen.findByTestId('decline-sheet');
    await fireEvent.press(within(sheet).getByTestId('decline-confirm'));
    expect(await within(sheet).findByText('Pick a reason or write a note.')).toBeOnTheScreen();
    await fireEvent.press(within(sheet).getByRole('button', { name: 'Other' }));
    await fireEvent.press(within(sheet).getByTestId('decline-confirm'));
    expect(await within(sheet).findByText('Write the reason.')).toBeOnTheScreen();
    await fireEvent.press(within(sheet).getByRole('button', { name: 'Not expected today' }));
    await fireEvent.changeText(within(sheet).getByTestId('decline-note'), 'Please book for Monday');
    await fireEvent.press(within(sheet).getByTestId('decline-confirm'));
    expect(await screen.findByTestId('request-outcome-rq_tariq')).toHaveTextContent('Declined by Hamza Ali: Not expected today: Please book for Monday');
    expect(db.current.requests.find((x) => x.id === 'rq_tariq')).toMatchObject({ status: 'declined', reason: 'Not expected today: Please book for Monday' });
    expect(db.current.messages.at(-1)?.text).toMatch(/declined: Not expected today: Please book for Monday/);
    expect(db.current.pushes.at(-1)).toMatchObject({ userId: 'u_imran', title: 'Request declined: Tariq Mehmood' });
  });

  it('shows the empty state when nothing waits', async () => {
    for (const r of db.current.requests) r.status = 'declined';
    await startApp('/requests');
    expect(await screen.findByText('No requests waiting')).toBeOnTheScreen();
  });

  it('shows the offline state without data, and blocks deciding while offline', async () => {
    setOnline(false);
    const app = await startApp('/requests');
    expect(await screen.findByTestId('state-error', {}, { timeout: 4000 })).toHaveTextContent(/You are offline/);
    setOnline(true);
    await restartApp(app, '/requests');
    await screen.findByTestId('request-rq_farhan');
    setOnline(false);
    await fireEvent.press(screen.getByTestId('request-approve-rq_farhan'));
    // The connection dropped as the member tapped: nothing is decided, and they are told why.
    expect(await screen.findByText('No connection. Check your network and try again.')).toBeOnTheScreen();
    expect(db.current.requests.find((x) => x.id === 'rq_farhan')?.status).toBe('pending');
  });
});

describe('request permissions', () => {
  it('guards cannot open requests and do not see the Home card', async () => {
    await signedInDevice('imran.shah');
    const app = await startApp('/home');
    await screen.findByTestId('home-actions');
    expect(screen.queryByTestId('home-requests')).toBeNull();
    await restartApp(app, '/requests');
    expect(await screen.findByTestId('state-not-allowed')).toBeOnTheScreen();
  });

  it('admins can decide requests', async () => {
    await signedInDevice('sara.qureshi');
    await startApp('/requests');
    expect(await screen.findByTestId('request-approve-rq_nadia')).toBeOnTheScreen();
  });
});

describe('decline rules', () => {
  const parse = (v: { chip: null | 'other' | 'host_unavailable'; note: string }) => declineSchema().safeParse(v);
  it('needs a chip or a note, and a note for Other', () => {
    expect(parse({ chip: null, note: '' }).success).toBe(false);
    expect(parse({ chip: 'other', note: ' ' }).success).toBe(false);
    expect(parse({ chip: null, note: 'Host is away' }).success).toBe(true);
    expect(parse({ chip: 'host_unavailable', note: '' }).success).toBe(true);
  });
  it('sends the chip with the note after it', () => {
    expect(declineReason({ chip: 'host_unavailable', note: '' })).toBe('Host not available');
    expect(declineReason({ chip: 'host_unavailable', note: 'on leave' })).toBe('Host not available: on leave');
    expect(declineReason({ chip: 'other', note: 'Wrong site' })).toBe('Wrong site');
  });
});
