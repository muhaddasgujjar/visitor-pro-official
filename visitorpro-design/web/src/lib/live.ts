/**
 * Live updates over the API's WebSocket (contract section 13). A browser cannot set headers on a
 * WebSocket, so it signs in with its first message; the token never goes in the URL.
 *
 * Events only say that something changed; the console then refetches the affected queries. While the
 * socket is down, queries poll every 30 seconds instead (PRD section 11).
 */
export type LiveEvent = { type: 'ready' | 'onsite.count' | 'request.new' | 'alert.new'; data: Record<string, unknown> };

export type LiveOptions = {
  url: string;
  getToken: () => string | null;
  orgId: string;
  onEvent: (e: LiveEvent) => void;
  onStatus: (connected: boolean) => void;
  /** Close code 4401: the token was refused or expired. Resolve true when a new one is ready. */
  refresh: () => Promise<boolean>;
  /** Close code 4403: no longer a member of this organization. */
  onForbidden: () => void;
  WebSocketImpl?: typeof WebSocket;
};

const MAX_BACKOFF_MS = 30_000;

export function connectLive(o: LiveOptions): () => void {
  const WS = o.WebSocketImpl ?? WebSocket;
  let ws: WebSocket | null = null;
  let stopped = false;
  let attempt = 0;
  let retry: ReturnType<typeof setTimeout> | null = null;

  const later = (ms: number) => {
    if (stopped) return;
    retry = setTimeout(open, ms);
  };

  function open() {
    if (stopped) return;
    const token = o.getToken();
    if (!token) return later(1000);
    const socket = new WS(o.url);
    ws = socket;
    socket.onopen = () => socket.send(JSON.stringify({ type: 'auth', token, orgId: o.orgId }));
    socket.onmessage = (m) => {
      let e: LiveEvent;
      try {
        e = JSON.parse(String(m.data)) as LiveEvent;
      } catch {
        return;
      }
      if (e.type === 'ready') {
        attempt = 0;
        o.onStatus(true);
      }
      o.onEvent(e);
    };
    socket.onclose = (c) => {
      if (ws !== socket) return;
      ws = null;
      o.onStatus(false);
      if (stopped) return;
      if (c.code === 4403) return o.onForbidden();
      if (c.code === 4401) {
        void o.refresh().then((ok) => (ok ? later(0) : undefined));
        return;
      }
      attempt += 1;
      later(Math.min(1000 * 2 ** (attempt - 1), MAX_BACKOFF_MS));
    };
  }

  open();
  return () => {
    stopped = true;
    if (retry) clearTimeout(retry);
    const s = ws;
    ws = null;
    s?.close();
  };
}
