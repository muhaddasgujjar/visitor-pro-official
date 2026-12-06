import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import { db } from '@/mocks/db';

import { restartApp, signedInDevice, startApp } from '../../../../test/app';
import { signInAs } from '../../../../test/mockClient';
import { setOnline } from '../../../../test/network';
import { parseWatchTarget, toAddInput, watchlistSchema } from '../rules';

const NEW_CNIC = '61101-7766554-3';

describe('watchlist (admin)', () => {
  beforeEach(() => signedInDevice('sara.qureshi'));

  it('lists blocked people with masked ID numbers only, from Profile', async () => {
    await startApp('/profile');
    await fireEvent.press(await screen.findByTestId('profile-watchlist'));
    const list = await screen.findByTestId('watchlist-list');
    expect(within(list).getByText('Blocked (2)')).toBeOnTheScreen();
    expect(screen.getByTestId('watch-id-w_5521')).toHaveTextContent('CNIC ·····-·······-5521');
    expect(screen.getByTestId('watch-w_kashif')).toHaveTextContent(/Kashif M\..*Banned by management.*Added by Sara Qureshi/);
    expect(screen.queryByText(/35202-9988552-1/)).toBeNull();
  });

  it('adds by ID number with a reason: masked in the list, audited without the full number, and screened at check-in', async () => {
    await startApp('/watchlist');
    await screen.findByTestId('watchlist-list');
    await fireEvent.changeText(screen.getByTestId('watchlist-target'), '6110177665543');
    await fireEvent.press(screen.getByTestId('watchlist-add'));
    expect(await screen.findByText('Pick a reason.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Safety incident' }));
    await fireEvent.press(screen.getByTestId('watchlist-add'));
    expect(await screen.findByText('Blocked (3)')).toBeOnTheScreen();
    const entry = db.current.watchlist[0]!;
    expect(entry).toMatchObject({ idNumberFull: NEW_CNIC, reasonCode: 'safety', reason: 'Safety incident', createdBy: 'u_sara' });
    expect(screen.getByTestId(`watch-id-${entry.id}`)).toHaveTextContent('CNIC ·····-·······-5543');
    expect(screen.queryByText(new RegExp(NEW_CNIC))).toBeNull();
    const log = db.current.audit[0]!;
    expect(log).toMatchObject({ action: 'watchlist.add', actorName: 'Sara Qureshi', targetId: entry.id });
    expect(log.summary).not.toContain(NEW_CNIC);

    // Screening at check-in still stops this person (the registration check the walk-in flow uses).
    const desk = await signInAs('hamza.ali');
    expect((await desk.visits.check({ name: 'Someone', phone: '+92 300 9990001', idType: 'cnic', idNumber: NEW_CNIC })).watchlist).toEqual({ reason: 'Safety incident' });
  });

  it('adds by name with Other only when a note says why', async () => {
    await startApp('/watchlist');
    await screen.findByTestId('watchlist-list');
    await fireEvent.changeText(screen.getByTestId('watchlist-target'), 'Omar Sheikh');
    await fireEvent.press(screen.getByRole('button', { name: 'Other' }));
    await fireEvent.press(screen.getByTestId('watchlist-add'));
    expect(await screen.findByText('Write the reason.')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId('watchlist-note'), 'Threatened reception staff');
    await fireEvent.press(screen.getByTestId('watchlist-add'));
    expect(await screen.findByText('Blocked (3)')).toBeOnTheScreen();
    expect(db.current.watchlist[0]).toMatchObject({ name: 'Omar Sheikh', reasonCode: 'other', reason: 'Threatened reception staff' });
    const desk = await signInAs('hamza.ali');
    expect((await desk.visits.check({ name: 'Omar Sheikh', phone: '+92 300 9990002' })).watchlist).toEqual({ reason: 'Threatened reception staff' });
  });

  it('removes only after confirming, with an audit entry, and screening stops', async () => {
    await startApp('/watchlist');
    await fireEvent.press(await screen.findByTestId('watch-remove-w_5521'));
    const sheet = await screen.findByTestId('watchlist-remove-sheet');
    expect(db.current.watchlist.some((w) => w.id === 'w_5521')).toBe(true);
    await fireEvent.press(within(sheet).getByTestId('watchlist-remove-confirm'));
    await waitFor(() => expect(screen.queryByTestId('watch-w_5521')).toBeNull());
    expect(screen.getByText('Blocked (1)')).toBeOnTheScreen();
    expect(db.current.audit[0]).toMatchObject({ action: 'watchlist.remove', targetId: 'w_5521', summary: 'Sara removed ·····-·······-5521 from the watchlist' });
    const desk = await signInAs('hamza.ali');
    expect((await desk.visits.check({ name: 'Visitor', phone: '+92 300 9990003', idType: 'cnic', idNumber: '35202-9988552-1' })).watchlist).toBeNull();
  });

  it('shows the empty and offline states', async () => {
    db.current.watchlist = [];
    const app = await startApp('/watchlist');
    expect(await screen.findByText('Nobody is on the watchlist')).toBeOnTheScreen();
    setOnline(false);
    await restartApp(app, '/watchlist');
    expect(await screen.findByTestId('state-error', {}, { timeout: 4000 })).toHaveTextContent(/You are offline/);
  });
});

describe('watchlist permissions', () => {
  it.each(['hamza.ali', 'imran.shah'])('%s cannot open the watchlist or see it in Profile', async (username) => {
    await signedInDevice(username);
    const app = await startApp('/profile');
    await screen.findByTestId('profile-screen');
    expect(screen.queryByTestId('profile-watchlist')).toBeNull();
    await restartApp(app, '/watchlist');
    expect(await screen.findByTestId('state-not-allowed')).toBeOnTheScreen();
  });
});

describe('watchlist rules', () => {
  it('reads one field as a name or an ID number', () => {
    expect(parseWatchTarget('6110177665543')).toEqual({ idNumber: NEW_CNIC });
    expect(parseWatchTarget(' 61101-7766554-3 ')).toEqual({ idNumber: NEW_CNIC });
    expect(parseWatchTarget('AB12345')).toEqual({ name: 'AB12345' });
    expect(parseWatchTarget('Omar Sheikh')).toEqual({ name: 'Omar Sheikh' });
    expect(parseWatchTarget('  ')).toBeNull();
  });
  it('needs a target, a reason, and a note for Other', () => {
    const ok = (v: object) => watchlistSchema().safeParse({ target: '', reason: null, note: '', ...v }).success;
    expect(ok({ target: 'Omar', reason: 'banned' })).toBe(true);
    expect(ok({ target: 'Omar' })).toBe(false);
    expect(ok({ reason: 'banned' })).toBe(false);
    expect(ok({ target: '123', reason: 'banned' })).toBe(false);
    expect(ok({ target: 'Omar', reason: 'other', note: '' })).toBe(false);
    expect(toAddInput({ target: '6110177665543', reason: 'failed_id', note: '' })).toEqual({ idNumber: NEW_CNIC, reason: 'failed_id', note: undefined });
  });
});
