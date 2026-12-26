'use client';

import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useStore } from 'zustand';

import { liveUrl } from '~/lib/config';
import { connectLive } from '~/lib/live';
import { browserDeps, createSession, type Session, type SessionState } from '~/lib/session';

const SessionContext = createContext<Session | null>(null);
const LiveContext = createContext(false);

export function useSessionApi(): Session {
  const s = useContext(SessionContext);
  if (!s) throw new Error('useSessionApi outside <Providers>');
  return s;
}

export function useSession<T>(select: (s: SessionState) => T): T {
  return useStore(useSessionApi().store, select);
}

/** The signed-in user's role in the active organization. */
export function useRole() {
  return useSession((s) => s.orgs.find((o) => o.id === s.orgId)?.role ?? null);
}

/** True while the WebSocket is connected; queries poll when it is not. */
export function useLiveConnected(): boolean {
  return useContext(LiveContext);
}

/** Refetch every 30 seconds only while live updates are down. */
export function usePollInterval(): number | false {
  return useLiveConnected() ? false : 30_000;
}

function Live({ children }: { children: ReactNode }) {
  const session = useSessionApi();
  const status = useSession((s) => s.status);
  const orgId = useSession((s) => s.orgId);
  const qc = useQueryClient();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (status !== 'signedIn' || !orgId) return;
    const stop = connectLive({
      url: liveUrl(),
      orgId,
      getToken: () => session.store.getState().accessToken,
      refresh: session.refresh,
      onForbidden: () => void session.reloadAccount(),
      onStatus: setConnected,
      onEvent: (e) => {
        if (e.type === 'onsite.count') void qc.invalidateQueries({ queryKey: [orgId, 'visits'] });
        if (e.type === 'alert.new') void qc.invalidateQueries({ queryKey: [orgId, 'alerts'] });
        if (e.type === 'onsite.count' || e.type === 'request.new' || e.type === 'alert.new') {
          void qc.invalidateQueries({ queryKey: [orgId, 'summary'] });
        }
      },
    });
    return () => {
      stop();
      setConnected(false);
    };
  }, [status, orgId, session, qc]);

  return <LiveContext.Provider value={connected}>{children}</LiveContext.Provider>;
}

export function Providers({ children, session: given }: { children: ReactNode; session?: Session }) {
  const [session] = useState(() => given ?? createSession(browserDeps()));
  const [qc] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 10_000, retry: 1, refetchOnWindowFocus: true } },
      }),
  );

  useEffect(() => {
    if (session.store.getState().status === 'loading') void session.bootstrap();
    // Nothing from one account may show for the next.
    return session.store.subscribe((s, prev) => {
      if (s.status === 'signedOut' && prev.status !== 'signedOut') qc.clear();
    });
  }, [session, qc]);

  return (
    <SessionContext.Provider value={session}>
      <QueryClientProvider client={qc}>
        <Live>{children}</Live>
      </QueryClientProvider>
    </SessionContext.Provider>
  );
}
