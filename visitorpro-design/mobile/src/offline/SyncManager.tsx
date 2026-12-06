import { useEffect } from 'react';

import { useToast } from '@/components/ui';
import { useIsOffline } from '@/lib/network';
import { useSessionStore } from '@/store/session';

import { flushQueue, loadQueue, useMyQueue, useQueueStore } from './queue';

/** While items wait and the phone is online, try again this often (a server error or a flaky link). */
export const SYNC_RETRY_MS = 20_000;

/**
 * Mounted once at the root: loads the queue at start, sends it when the user is signed in and the
 * connection is back, retries on a timer while items wait, and shows a notice when the server rejects one.
 */
export function SyncManager() {
  const offline = useIsOffline();
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  const pending = useMyQueue().filter((i) => i.status === 'pending').length;
  const notice = useQueueStore((s) => s.notice);
  const toast = useToast();

  useEffect(() => {
    loadQueue().catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!signedIn || offline || pending === 0) return undefined;
    void flushQueue();
    const timer = setInterval(() => void flushQueue(), SYNC_RETRY_MS);
    return () => clearInterval(timer);
  }, [signedIn, offline, pending]);

  useEffect(() => {
    if (notice) toast.show(notice.text, 'warning');
    // toast is stable for the provider's lifetime; a new notice id shows a new toast.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notice?.id]);

  return null;
}
