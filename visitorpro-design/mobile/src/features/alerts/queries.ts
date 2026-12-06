import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';

import { api } from '@/api';
import type { Alert, Page } from '@/api/schema';
import { orgKey } from '@/lib/queryClient';
import { useSessionStore } from '@/store/session';

export const ALERTS_PAGE_SIZE = 20;
/** The unread count is also refreshed on every push; polling covers phones without push. */
export const ALERT_POLL_MS = 30_000;

const useOrgId = () => useSessionStore((s) => s.orgId);
export const alertsKey = (orgId: string | null) => orgKey(orgId, 'alerts');

/** The member's own unread alerts: drives the Alerts tab badge and the Home bell dot. */
export function useUnreadCount() {
  const orgId = useOrgId();
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  return useQuery({
    queryKey: [...alertsKey(orgId), 'count'],
    enabled: !!orgId && signedIn,
    queryFn: () => api.alerts.count(),
    refetchInterval: ALERT_POLL_MS,
  });
}

export function useAlertList(unreadOnly: boolean) {
  const orgId = useOrgId();
  return useInfiniteQuery({
    queryKey: [...alertsKey(orgId), 'list', unreadOnly],
    enabled: !!orgId,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => api.alerts.list({ unread: unreadOnly, cursor: pageParam ?? undefined, limit: ALERTS_PAGE_SIZE }),
    getNextPageParam: (last) => last.nextCursor,
  });
}

type AlertPages = InfiniteData<Page<Alert>, string | null>;

/** Marks one alert read: the row and the count change at once, then the server confirms. */
export function useMarkRead() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (alertId: string) => api.alerts.markRead(alertId),
    onMutate: (alertId) => {
      const at = new Date().toISOString();
      let changed = false;
      client.setQueriesData<AlertPages>({ queryKey: [...alertsKey(orgId), 'list'] }, (data) =>
        data
          ? {
              ...data,
              pages: data.pages.map((p) => ({
                ...p,
                items: p.items.map((a) => {
                  if (a.id !== alertId || a.readAt) return a;
                  changed = true;
                  return { ...a, readAt: at };
                }),
              })),
            }
          : data,
      );
      if (changed) client.setQueryData<{ unread: number }>([...alertsKey(orgId), 'count'], (c) => (c ? { unread: Math.max(0, c.unread - 1) } : c));
    },
    onSettled: () => client.invalidateQueries({ queryKey: alertsKey(orgId) }),
  });
}

export function useMarkAllRead() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.alerts.markAllRead(),
    onSuccess: (count) => client.setQueryData([...alertsKey(orgId), 'count'], count),
    onSettled: () => client.invalidateQueries({ queryKey: alertsKey(orgId) }),
  });
}
