import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { vi } from 'vitest';

import type { FetchLike } from '@/api/client';
import type { Settings } from '@/api/schema';

import { apiFetch, resetMockApi, signedIn } from '~/test/harness';
import { renderWith } from '~/test/render';

import { WalkIn } from './walk-in';

// jsdom has no canvas and no image decoder: the photo comes out as it went in.
vi.mock('./photo', () => ({ toJpeg: async (b: Blob) => new Blob([b], { type: 'image/jpeg' }) }));

beforeEach(() => {
  resetMockApi();
  vi.stubGlobal('scrollTo', () => undefined);
  Object.assign(URL, { createObjectURL: () => 'blob:photo', revokeObjectURL: () => undefined });
});

const picture = () => new File(['picture'], 'id.png', { type: 'image/png' });
const submit = (user: UserEvent) => user.click(screen.getByRole('button', { name: 'Check in and issue pass' }));

/** Records the calls the console makes, and can make one fail. */
function spying(fail?: (url: string, method: string) => boolean) {
  const calls: { method: string; path: string; body: string; key: string | null }[] = [];
  const fetch: FetchLike = async (input, init = {}) => {
    const url = String(input);
    const method = init.method ?? 'GET';
    const res = await apiFetch(input, init);
    if (method !== 'GET') calls.push({ method, path: new URL(url).pathname.replace(/^.*\/v1/, ''), body: typeof init.body === 'string' ? init.body : '', key: new Headers(init.headers as HeadersInit).get('Idempotency-Key') });
    // The server did the work, but the answer is lost.
    if (fail?.(url, method)) throw new TypeError('Failed to fetch');
    return res;
  };
  return { calls, fetch };
}

async function open(username = 'sara.qureshi', settings: Partial<Settings> = {}, fetch?: FetchLike) {
  if (Object.keys(settings).length) await (await signedIn('sara.qureshi')).api.settings.update(settings);
  const session = await signedIn(username, fetch ? { fetch } : undefined);
  renderWith(session, <WalkIn />);
  await screen.findByLabelText('Full name');
  return { session, user: userEvent.setup() };
}

async function fill(user: UserEvent, over: { name?: string; phone?: string; id?: string } = {}) {
  await user.type(screen.getByLabelText('Full name'), over.name ?? 'Zara Iqbal');
  await user.type(screen.getByLabelText('Mobile number'), over.phone ?? '0300 5556677');
  const purpose = screen.getByLabelText<HTMLSelectElement>('Purpose of visit');
  await user.selectOptions(purpose, purpose.options[1]!.value);
  await user.type(screen.getByLabelText('ID number'), over.id ?? '3520212345671');
  await user.upload(screen.getByLabelText('Photo of the ID', { selector: 'input' }), picture());
  await screen.findByAltText('Photo of the ID, as it will be saved');
  const box = screen.queryByRole('checkbox');
  if (box) await user.click(box);
}

it('marks what is missing and goes to the first field', async () => {
  const { user } = await open();
  await submit(user);
  expect(screen.getByLabelText('Full name')).toHaveFocus();
  expect(screen.getByText('Enter the ID number.')).toBeInTheDocument();
  expect(screen.getByText('Add a photo of the ID.')).toBeInTheDocument();
  expect(screen.getByText('The visitor has to accept this first.')).toBeInTheDocument();
  await user.type(screen.getByLabelText('Full name'), 'Z');
  expect(screen.queryByText("Enter the visitor's name.")).not.toBeInTheDocument();
});

it('registers a visitor, shows the pass, sends it, and starts clean for the next one', async () => {
  const { session, user } = await open();
  await fill(user);
  expect(screen.getByLabelText('ID number')).toHaveValue('35202-1234567-1');
  await submit(user);

  expect(await screen.findByRole('heading', { name: 'Zara Iqbal is checked in' })).toHaveFocus();
  expect(screen.getByRole('img', { name: /^QR code of pass VP-/ })).toBeInTheDocument();
  expect(document.body.textContent).not.toContain('1234567-1');
  const visit = (await session.api.visits.list({ q: 'Zara Iqbal' })).items[0]!;
  expect(visit).toMatchObject({ status: 'on_site', hostName: 'Sara Qureshi' });
  expect((await session.api.visits.get(visit.id)).idImageKey).toMatch(/^id\//);

  await user.click(screen.getByRole('button', { name: 'WhatsApp' }));
  expect((await screen.findByRole('link', { name: 'Send on WhatsApp' })).getAttribute('href')).toMatch(/^https:\/\/wa\.me\/923005556677\?text=/);

  await user.click(screen.getByRole('button', { name: 'Register another' }));
  expect(screen.getByLabelText('Full name')).toHaveValue('');
  expect(screen.getByLabelText('ID number')).toHaveValue('');
  expect(screen.getByRole('checkbox')).not.toBeChecked();
});

it('follows the organization: no photo box or consent when they are off, and the ID is optional', async () => {
  const { user } = await open('sara.qureshi', { requireIdScan: false, consent: false, photoPolicy: 'off' });
  expect(screen.queryByText('Visitor photo')).not.toBeInTheDocument();
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  await user.type(screen.getByLabelText('Full name'), 'Omar Farooq');
  await user.type(screen.getByLabelText('Mobile number'), '+92 301 1112223');
  await user.selectOptions(screen.getByLabelText('Purpose of visit'), screen.getByLabelText<HTMLSelectElement>('Purpose of visit').options[1]!.value);
  await submit(user);
  expect(await screen.findByRole('heading', { name: 'Omar Farooq is checked in' })).toBeInTheDocument();
});

it('warns about a possible duplicate and registers only when told to', async () => {
  const { session, user } = await open();
  await fill(user);
  await submit(user);
  await user.click(await screen.findByRole('button', { name: 'Register another' }));
  await fill(user, { name: 'Zara I.' });
  await submit(user);

  const panel = await screen.findByRole('group', { name: 'This visitor may already be here' });
  expect(within(panel).getByText('Zara Iqbal')).toBeInTheDocument();
  expect((await session.api.visits.list({ q: 'Zara I.' })).items).toHaveLength(0);
  await user.click(within(panel).getByRole('button', { name: 'Register anyway' }));
  expect(await screen.findByRole('heading', { name: 'Zara I. is checked in' })).toBeInTheDocument();
});

it('stops at a watchlist match before any photo is sent; an admin may let them in with a note', async () => {
  const { calls, fetch } = spying();
  const { user } = await open('sara.qureshi', {}, fetch);
  await fill(user, { id: '3520299885521' });
  await submit(user);

  const panel = await screen.findByRole('group', { name: 'Watchlist match' });
  expect(panel).toHaveTextContent('Failed ID check');
  expect(calls.some((c) => c.path === '/uploads/sign' || c.method === 'PUT')).toBe(false);
  const letIn = within(panel).getByRole('button', { name: 'Let in with this note' });
  expect(letIn).toBeDisabled();
  await user.type(within(panel).getByLabelText('Why they may enter'), 'Cleared by the police');
  await user.click(letIn);
  expect(await screen.findByRole('heading', { name: 'Zara Iqbal is checked in' })).toBeInTheDocument();
  expect(calls.find((c) => c.path === '/visits')?.body).toContain('Cleared by the police');
});

it('gives staff no way past a watchlist match', async () => {
  const { user } = await open('hamza.ali');
  await fill(user, { id: '3520299885521' });
  await submit(user);
  const panel = await screen.findByRole('group', { name: 'Watchlist match' });
  expect(within(panel).getByText('Ask security or an admin to review this visitor.')).toBeInTheDocument();
  expect(within(panel).queryByRole('button', { name: 'Let in with this note' })).not.toBeInTheDocument();
  await user.click(within(panel).getByRole('button', { name: 'Cancel registration' }));
  expect(screen.getByLabelText('ID number')).toHaveValue('');
});

it('registers once when the answer is lost and the person tries again', async () => {
  let drop = true;
  const { calls, fetch } = spying((url, method) => {
    if (!drop || method !== 'POST' || !/\/visits$/.test(url)) return false;
    drop = false;
    return true;
  });
  const { session, user } = await open('sara.qureshi', {}, fetch);
  await fill(user);
  await submit(user);
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  expect(screen.getByLabelText('Full name')).toHaveValue('Zara Iqbal');

  await submit(user);
  // No duplicate warning about the visitor's own registration, and no second upload.
  expect(await screen.findByRole('heading', { name: 'Zara Iqbal is checked in' })).toBeInTheDocument();
  const creates = calls.filter((c) => c.path === '/visits');
  expect(creates).toHaveLength(2);
  expect(creates[0]).toEqual(creates[1]);
  expect(calls.filter((c) => c.path === '/uploads/sign')).toHaveLength(1);
  expect((await session.api.visits.list({ q: 'Zara Iqbal' })).items).toHaveLength(1);
});

describe('the camera', () => {
  const setCamera = (getUserMedia: () => Promise<unknown>) => Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
  const useCamera = () => within(screen.getByRole('group', { name: 'Photo of the ID' })).getByRole('button', { name: 'Use camera' });

  it('says why it did not open', async () => {
    setCamera(() => Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' })));
    const { user } = await open();
    await user.click(useCamera());
    expect(await screen.findByText(/The browser is blocking the camera/)).toBeInTheDocument();
  });

  it('turns off when the picture is cancelled', async () => {
    const stop = vi.fn();
    setCamera(async () => ({ getTracks: () => [{ stop }] }));
    const { user } = await open();
    await user.click(useCamera());
    expect(await screen.findByLabelText('Camera picture')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(stop).toHaveBeenCalled());
    expect(screen.queryByLabelText('Camera picture')).not.toBeInTheDocument();
  });
});
