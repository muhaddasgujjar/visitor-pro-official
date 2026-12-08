import { connectLive, type LiveEvent } from './live';

/** A WebSocket stand-in the test drives by hand. */
class FakeSocket {
  static all: FakeSocket[] = [];
  sent: string[] = [];
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((m: { data: string }) => void) | null = null;
  onclose: ((c: { code: number }) => void) | null = null;
  constructor(readonly url: string) {
    FakeSocket.all.push(this);
  }
  send(s: string) {
    this.sent.push(s);
  }
  close() {
    this.closed = true;
  }
  open() {
    this.onopen?.();
  }
  message(e: LiveEvent) {
    this.onmessage?.({ data: JSON.stringify(e) });
  }
  drop(code: number) {
    this.onclose?.({ code });
  }
}

function start(over: Partial<Parameters<typeof connectLive>[0]> = {}) {
  const events: LiveEvent[] = [];
  const statuses: boolean[] = [];
  const refresh = vi.fn(async () => true);
  const onForbidden = vi.fn();
  let token = 'tok-1';
  const stop = connectLive({
    url: 'ws://api/v1/ws',
    orgId: 'org-1',
    getToken: () => token,
    onEvent: (e) => events.push(e),
    onStatus: (s) => statuses.push(s),
    refresh,
    onForbidden,
    WebSocketImpl: FakeSocket as unknown as typeof WebSocket,
    ...over,
  });
  return { events, statuses, refresh, onForbidden, stop, setToken: (t: string) => (token = t) };
}

beforeEach(() => {
  FakeSocket.all = [];
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

it('signs in with its first message, never in the URL', () => {
  const live = start();
  const ws = FakeSocket.all[0]!;
  expect(ws.url).toBe('ws://api/v1/ws');
  ws.open();
  expect(JSON.parse(ws.sent[0]!)).toEqual({ type: 'auth', token: 'tok-1', orgId: 'org-1' });
  ws.message({ type: 'ready', data: { orgId: 'org-1', role: 'admin' } });
  ws.message({ type: 'onsite.count', data: { count: 4 } });
  expect(live.statuses).toEqual([true]);
  expect(live.events.map((e) => e.type)).toEqual(['ready', 'onsite.count']);
  live.stop();
  expect(ws.closed).toBe(true);
});

it('reconnects with growing waits after a dropped connection', () => {
  const live = start();
  FakeSocket.all[0]!.drop(1006);
  expect(live.statuses).toEqual([false]);
  vi.advanceTimersByTime(999);
  expect(FakeSocket.all).toHaveLength(1);
  vi.advanceTimersByTime(1);
  expect(FakeSocket.all).toHaveLength(2);
  FakeSocket.all[1]!.drop(1006);
  vi.advanceTimersByTime(1999);
  expect(FakeSocket.all).toHaveLength(2);
  vi.advanceTimersByTime(1);
  expect(FakeSocket.all).toHaveLength(3);
  live.stop();
});

it('gets a new token when the server asks to sign in again (4401), then reconnects with it', async () => {
  const live = start();
  live.setToken('tok-2');
  FakeSocket.all[0]!.drop(4401);
  expect(live.refresh).toHaveBeenCalledTimes(1);
  await vi.runAllTimersAsync();
  const ws = FakeSocket.all[1]!;
  ws.open();
  expect(JSON.parse(ws.sent[0]!).token).toBe('tok-2');
  live.stop();
});

it('stops when no longer a member (4403)', async () => {
  const live = start();
  FakeSocket.all[0]!.drop(4403);
  await vi.runAllTimersAsync();
  expect(live.onForbidden).toHaveBeenCalledTimes(1);
  expect(FakeSocket.all).toHaveLength(1);
});

it('does not reconnect after it was stopped', async () => {
  const live = start();
  live.stop();
  FakeSocket.all[0]!.drop(1006);
  await vi.runAllTimersAsync();
  expect(FakeSocket.all).toHaveLength(1);
});
