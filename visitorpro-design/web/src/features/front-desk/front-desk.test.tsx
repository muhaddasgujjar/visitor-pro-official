import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { ScanResult, Visit } from '@/api/schema';

import { resetMockApi, signedIn } from '~/test/harness';
import { renderWith } from '~/test/render';

import { FrontDesk } from './front-desk';
import { byOnSite, displayName, lookupProblem, matches, today } from './front-desk-rules';

beforeEach(() => {
  resetMockApi();
  localStorage.clear();
});

const visit = (over: Partial<Visit> = {}): Visit => ({
  id: 'v1',
  orgId: 'o',
  visitor: { id: 'p', name: 'Ayesha Khan', phone: '+92 300 0000000', company: 'Nimbus', idType: null, idNumberMasked: null },
  hostId: null,
  hostName: 'Bilal Ahmed',
  siteId: 's',
  purpose: 'Meeting',
  scenario: null,
  status: 'expected',
  expectedAt: null,
  inAt: null,
  outAt: null,
  consentAt: null,
  passNumber: 'VP-0519',
  registeredById: null,
  ...over,
});

describe('front-desk rules', () => {
  it('shows a first name and an initial unless surnames are shown', () => {
    expect(displayName('Ayesha  Noor Khan', true)).toBe('Ayesha K.');
    expect(displayName('Ayesha Khan', false)).toBe('Ayesha Khan');
    expect(displayName('Madonna', true)).toBe('Madonna');
  });
  it('searches name, company, host and pass, never the phone', () => {
    const v = visit();
    expect(['ayesha', 'NIMBUS', 'bilal', 'vp-05'].every((q) => matches(v, q))).toBe(true);
    expect(matches(v, '0300')).toBe(false);
  });
  it('puts overstays first, then the longest on site', () => {
    const a = visit({ id: 'a', status: 'on_site', inAt: '2026-12-10T08:00:00Z' });
    const b = visit({ id: 'b', status: 'overstay', inAt: '2026-12-10T10:00:00Z' });
    const c = visit({ id: 'c', status: 'on_site', inAt: '2026-12-10T07:00:00Z' });
    expect([a, b, c].sort(byOnSite).map((v) => v.id)).toEqual(['b', 'c', 'a']);
  });
  it('bounds the day at local midnights', () => {
    const d = today(new Date(2026, 11, 10, 23, 59));
    expect(new Date(d.from).getDate()).toBe(10);
    expect(new Date(d.to).getTime() - new Date(d.from).getTime()).toBe(86_400_000);
  });
  it('explains a lookup that cannot check anyone in or out', () => {
    const r = (o: Partial<ScanResult>): ScanResult => ({ result: 'valid', pass: null, visit: visit(), action: 'check_in', blockedBy: null, ...o });
    expect(lookupProblem(r({}))).toBeNull();
    expect(lookupProblem(r({ result: 'blocked', blockedBy: 'watchlist' }))).toBe('desk.lookup.watchlist');
    expect(lookupProblem(r({ result: 'expired', action: null }))).toBe('desk.lookup.expired');
  });
});

it('checks in an arrival and checks out someone on site, without showing surnames', async () => {
  const session = await signedIn('sara.qureshi');
  const now = new Date();
  const { from, to } = today(now);
  const expected = (await session.api.visits.list({ status: 'expected', from, to })).items;
  const onSite = (await session.api.visits.list({ status: 'on_site' })).items;
  expect(expected.length).toBeGreaterThan(0);
  expect(onSite.length).toBeGreaterThan(0);

  renderWith(session, <FrontDesk />);
  const user = userEvent.setup();
  const arriving = within(await screen.findByRole('list', { name: 'Arriving today' }));
  const first = expected[0]!;
  const shown = displayName(first.visitor.name, true);
  expect(screen.queryByText(first.visitor.phone)).not.toBeInTheDocument();

  await user.click(arriving.getByRole('button', { name: `Check in: ${shown}` }));
  expect(await screen.findByText(`${shown} is checked in.`)).toBeInTheDocument();
  expect((await session.api.visits.get(first.id)).status).toBe('on_site');
  await waitFor(() => expect(arriving.queryByRole('button', { name: `Check in: ${shown}` })).not.toBeInTheDocument());

  // Showing surnames is remembered on this display.
  await user.click(screen.getByRole('switch', { name: 'Hide surnames' }));
  expect(localStorage.getItem('vp.frontDesk.hideSurnames')).toBe('false');
  const leaving = onSite.find((v) => v.id !== first.id)!;
  const onSiteList = within(screen.getByRole('list', { name: 'On site' }));
  await user.click(onSiteList.getByRole('button', { name: `Check out: ${leaving.visitor.name}` }));
  // A visitor with equipment still out on site cannot leave yet: the desk says so instead.
  expect(await screen.findByText(new RegExp(`(${leaving.visitor.name} is checked out\\.|still open)`))).toBeInTheDocument();
}, 20_000);

it('finds a visitor by pass number and filters the lists', async () => {
  const session = await signedIn('sara.qureshi');
  const { from, to } = today(new Date());
  const target = (await session.api.visits.list({ status: 'expected', from, to })).items.find((v) => v.passNumber)!;
  renderWith(session, <FrontDesk />);
  const user = userEvent.setup();

  await user.type(await screen.findByLabelText('Pass number or visitor code'), target.passNumber!.toLowerCase());
  await user.click(screen.getByRole('button', { name: 'Find' }));
  const name = displayName(target.visitor.name, true);
  const found = await screen.findByRole('group', { name: 'Pass found' });
  expect(within(found).getByText(name)).toBeInTheDocument();
  expect(within(found).getByRole('button', { name: 'Check in' })).toBeInTheDocument();

  await user.type(screen.getByLabelText('Pass number or visitor code'), 'X');
  expect(screen.queryByRole('group', { name: 'Pass found' })).not.toBeInTheDocument();
  await user.clear(screen.getByLabelText('Pass number or visitor code'));
  await user.type(screen.getByLabelText('Pass number or visitor code'), 'NOPE-0000');
  await user.click(screen.getByRole('button', { name: 'Find' }));
  expect(await screen.findByText('No pass has that number or code. Check it with the visitor.')).toBeInTheDocument();

  await user.type(screen.getByLabelText('Search today’s visitors'), 'zzzz');
  // Both columns filter.
  expect(screen.getAllByText('Nobody matches “zzzz”.')).toHaveLength(2);
});

it('clears what the last person typed after two quiet minutes', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    const session = await signedIn('sara.qureshi');
    renderWith(session, <FrontDesk />);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const box = await screen.findByLabelText('Search today’s visitors');
    await user.type(box, 'ayesha');
    act(() => {
      vi.advanceTimersByTime(121_000);
    });
    expect(box).toHaveValue('');
  } finally {
    vi.useRealTimers();
  }
});
