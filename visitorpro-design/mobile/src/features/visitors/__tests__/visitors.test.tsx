import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, renderHook, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { signIn } from '@/features/auth/session';
import { queryClient } from '@/lib/queryClient';

import { db } from '@/mocks/db';

import { restartApp, signedInDevice, startApp } from '../../../../test/app';
import { screenCaptureMock } from '../../../../test/nativeMocks';
import { useVisitList, VISITS_PAGE_SIZE } from '../queries';

const QueryWrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
const signInSession = (username: string) => signIn(username, 'visitorpro');

const chip = (label: string) => screen.getByRole('button', { name: label });
/** Names of the rendered rows, in order. */
const listData = () => screen.queryAllByTestId(/^visitor-row-/).map((row) => String(row.props.accessibilityLabel).split(',')[0]);

describe('visitors list', () => {
  beforeEach(() => signedInDevice('hamza.ali'));

  it('shows each filter with its count and filters the list', async () => {
    await startApp('/visitors');
    expect(await screen.findByRole('button', { name: 'All · 27' })).toBeOnTheScreen();
    expect(chip('On site · 3')).toBeOnTheScreen();
    expect(chip('Expected · 1')).toBeOnTheScreen();
    expect(chip('Left · 23')).toBeOnTheScreen();
    expect(chip('Overstay · 1')).toBeOnTheScreen();

    await fireEvent.press(chip('On site · 3'));
    await waitFor(() => expect(listData().sort()).toEqual(['Bilal Ahmed', 'Rina Sari', 'Usman Tariq']));
    expect(chip('On site · 3')).toHaveProp('accessibilityState', { selected: true });
    await fireEvent.press(chip('Overstay · 1'));
    await waitFor(() => expect(listData()).toEqual(['Bilal Ahmed']));
    // Rule 1: no ID number in the list, not even masked.
    expect(screen.queryByText(/·····/)).toBeNull();
  });

  it('loads the next page and refreshes on pull', async () => {
    await startApp('/visitors');
    await waitFor(() => expect(listData()).toHaveLength(20));
    expect(listData()[0]).toBe('Rina Sari');
    // Someone checks out at the gate; a pull to refresh shows it.
    db.current.visits.find((v) => v.id === 'v_rina')!.status = 'left';
    await act(async () => screen.getByTestId('visitors-list').props.refreshControl.props.onRefresh());
    expect(await screen.findByRole('button', { name: 'On site · 2' })).toBeOnTheScreen();
  });

  it('pages with the cursor until the last page', async () => {
    await signInSession('hamza.ali');
    const { result } = await renderHook(() => useVisitList('all', ''), { wrapper: QueryWrapper });
    await waitFor(() => expect(result.current.data?.pages).toHaveLength(1));
    expect(result.current.data?.pages[0]?.items).toHaveLength(VISITS_PAGE_SIZE);
    expect(result.current.hasNextPage).toBe(true);
    await act(() => result.current.fetchNextPage());
    await waitFor(() => expect(result.current.data?.pages).toHaveLength(2));
    expect(result.current.data?.pages[1]?.items).toHaveLength(7);
    expect(result.current.hasNextPage).toBe(false);
  });

  it('searches by name, company or pass number, and updates the counts', async () => {
    await startApp('/visitors');
    await screen.findByRole('button', { name: 'All · 27' });
    await fireEvent.changeText(screen.getByTestId('visitors-search'), 'nova');
    expect(await screen.findByRole('button', { name: 'All · 3' })).toBeOnTheScreen();
    expect(chip('On site · 1')).toBeOnTheScreen();
    expect(listData()).toContain('Bilal Ahmed');

    await fireEvent.changeText(screen.getByTestId('visitors-search'), 'VP-0469');
    await waitFor(() => expect(listData()).toEqual(['Usman Tariq']));

    await fireEvent.changeText(screen.getByTestId('visitors-search'), 'Rina');
    await waitFor(() => expect(listData()).toEqual(['Rina Sari']));

    await fireEvent.changeText(screen.getByTestId('visitors-search'), 'zzz');
    expect(await screen.findByText('Nothing matches "zzz"')).toBeOnTheScreen();
  });

  it('shows the empty state for an organization with no visitors', async () => {
    db.current.visits = db.current.visits.filter((v) => v.orgId !== 'org_crescent');
    await startApp('/visitors');
    expect(await screen.findByText(/No visitors yet in/)).toBeOnTheScreen();
  });

  it('opens the detail of a visitor', async () => {
    await startApp('/visitors');
    await fireEvent.press(await screen.findByTestId('visitor-row-v_rina'));
    expect(await screen.findByTestId('visit-name')).toHaveTextContent('Rina Sari');
  });
});

describe('visitor detail', () => {
  it('masks the ID, reveals it only through the audited endpoint, and blocks screenshots', async () => {
    await signedInDevice('imran.shah');
    screenCaptureMock.enableAppSwitcherProtectionAsync.mockClear();
    await startApp('/visit/v_rina');
    expect(await screen.findByTestId('visit-id-number')).toHaveTextContent('CNIC ·····-·······-4821');
    expect(screen.getByText('Encrypted')).toBeOnTheScreen();
    expect(screenCaptureMock.enableAppSwitcherProtectionAsync).toHaveBeenCalled();
    expect(screen.queryByText(/35202-1234482-1/)).toBeNull();

    const before = db.current.audit.filter((a) => a.action === 'id.view').length;
    await fireEvent.press(screen.getByTestId('visit-reveal'));
    await waitFor(() => expect(screen.getByTestId('visit-id-number')).toHaveTextContent('CNIC 35202-1234482-1'));
    const views = db.current.audit.filter((a) => a.action === 'id.view');
    expect(views).toHaveLength(before + 1);
    expect(views[0]).toMatchObject({ targetId: 'v_rina', actorName: 'Imran Shah', type: 'id_access' });
    expect(await screen.findByText('ID viewed')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('visit-reveal'));
    expect(screen.getByTestId('visit-id-number')).toHaveTextContent('CNIC ·····-·······-4821');
  });

  it('shows the visitor photo, and the ID image only on a tap that is audited', async () => {
    await signedInDevice('imran.shah');
    db.current.visits.find((v) => v.id === 'v_rina')!.photoKey = 'visitor_photo/rina.jpg';
    const idViews = () => db.current.audit.filter((a) => a.action === 'id.view').length;
    const before = idViews();
    await startApp('/visit/v_rina');
    expect(await screen.findByTestId('visit-images')).toBeOnTheScreen();
    await waitFor(() => expect(screen.getByTestId('visit-photo')).toBeEnabled());
    // Loading the photo is not an ID view.
    expect(idViews()).toBe(before);

    await fireEvent.press(screen.getByTestId('visit-id-image'));
    expect(await screen.findByText('ID of Rina Sari')).toBeOnTheScreen();
    expect(idViews()).toBe(before + 1);
    await fireEvent.press(screen.getByTestId('image-viewer-close'));
    await waitFor(() => expect(screen.queryByText('ID of Rina Sari')).toBeNull());
  });

  it('tells staff when the ID belongs to another host, and writes nothing', async () => {
    await signedInDevice('hamza.ali');
    const views = () => db.current.audit.filter((a) => a.action === 'id.view' && a.targetId === 'v_bilal').length;
    const before = views();
    await startApp('/visit/v_bilal');
    await fireEvent.press(await screen.findByTestId('visit-reveal'));
    expect(await screen.findByText('Your role does not allow this action.')).toBeOnTheScreen();
    expect(views()).toBe(before);
  });

  it('blocks check-out while an equipment pass for the visitor is open', async () => {
    await signedInDevice('imran.shah');
    await startApp('/visit/v_usman');
    expect(await screen.findByTestId('visit-equipment-open')).toHaveTextContent(/EQ-1042 is still open/);
    expect(screen.getByTestId('visit-check-out')).toBeDisabled();
  });

  it('checks a visitor out after confirming, and an expected one in', async () => {
    await signedInDevice('imran.shah');
    const app = await startApp('/visit/v_rina');
    await fireEvent.press(await screen.findByTestId('visit-check-out'));
    expect(await screen.findByText('Check out Rina Sari?')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('visit-confirm-check-out'));
    expect(await screen.findByText('Rina Sari checked out')).toBeOnTheScreen();
    await waitFor(() => expect(db.current.visits.find((v) => v.id === 'v_rina')?.status).toBe('left'));
    expect((await screen.findAllByText('Checked out')).length).toBeGreaterThan(0);
    expect(screen.queryByTestId('visit-check-out')).toBeNull();

    // A cold start straight into another visitor (a link opened while the session restores).
    await restartApp(app, '/visit/v_sana');
    await fireEvent.press(await screen.findByTestId('visit-check-in'));
    await waitFor(() => expect(db.current.visits.find((v) => v.id === 'v_sana')?.status).toBe('on_site'));
    expect(await screen.findByText('Sana Malik checked in')).toBeOnTheScreen();
  });
});
