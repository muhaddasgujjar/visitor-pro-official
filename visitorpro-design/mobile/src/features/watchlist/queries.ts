import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, newIdempotencyKey } from '@/api';
import type { AddWatchlistInput, Page, WatchlistEntry } from '@/api/schema';
import { orgKey } from '@/lib/queryClient';
import { useSessionStore } from '@/store/session';

const useOrgId = () => useSessionStore((s) => s.orgId);
export const watchlistKey = (orgId: string | null) => orgKey(orgId, 'watchlist');

export function useWatchlist(allowed: boolean) {
  const orgId = useOrgId();
  return useQuery({ queryKey: watchlistKey(orgId), enabled: !!orgId && allowed, queryFn: () => api.watchlist.list({ limit: 100 }) });
}

/** The server writes the audit entry for every add and remove. */
export function useAddToWatchlist() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: AddWatchlistInput) => api.watchlist.add(input, { idempotencyKey: newIdempotencyKey() }),
    onSuccess: (entry) => {
      client.setQueryData<Page<WatchlistEntry>>(watchlistKey(orgId), (p) => (p ? { ...p, items: [entry, ...p.items] } : p));
      void client.invalidateQueries({ queryKey: watchlistKey(orgId) });
    },
  });
}

export function useRemoveFromWatchlist() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (entryId: string) => api.watchlist.remove(entryId, { idempotencyKey: newIdempotencyKey() }),
    onSuccess: (_r, entryId) => {
      client.setQueryData<Page<WatchlistEntry>>(watchlistKey(orgId), (p) => (p ? { ...p, items: p.items.filter((w) => w.id !== entryId) } : p));
      void client.invalidateQueries({ queryKey: watchlistKey(orgId) });
    },
  });
}
