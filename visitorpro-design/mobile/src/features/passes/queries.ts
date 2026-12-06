import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { api } from '@/api';
import type { PassStatusFilter } from '@/api/schema';
import { orgKey } from '@/lib/queryClient';
import { useSessionStore } from '@/store/session';

export const PASSES_PAGE_SIZE = 20;
const useOrgId = () => useSessionStore((s) => s.orgId);

/** Every pass query of the active organization; a check-in or pre-booking invalidates them with this key. */
export const passesKey = (orgId: string | null) => orgKey(orgId, 'passes');

export function usePassCounts(q: string) {
  const orgId = useOrgId();
  return useQuery({ queryKey: [...passesKey(orgId), 'counts', q], enabled: !!orgId, queryFn: () => api.passes.counts(q || undefined), placeholderData: keepPreviousData });
}

export function usePassList(status: PassStatusFilter, q: string) {
  const orgId = useOrgId();
  return useInfiniteQuery({
    queryKey: [...passesKey(orgId), 'list', status, q],
    enabled: !!orgId,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => api.passes.list({ status, q: q || undefined, cursor: pageParam ?? undefined, limit: PASSES_PAGE_SIZE }),
    getNextPageParam: (last) => last.nextCursor,
  });
}

export function usePassDetail(passId: string) {
  const orgId = useOrgId();
  return useQuery({ queryKey: [...passesKey(orgId), 'detail', passId], enabled: !!orgId, queryFn: () => api.passes.get(passId) });
}
