import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, newIdempotencyKey } from '@/api';
import type { InviteChannel, PassStatusFilter } from '@/api/schema';
import { visitsKey } from '@/features/visitors/queries';
import { orgKey } from '@/lib/queryClient';
import { refreshGateList } from '@/offline/gateList';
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

/** Revoking also changes the visit (its pass) and, at the gate, the offline list. */
export function useRevokePass(passId: string) {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (reason: string) => api.passes.revoke(passId, { reason }, { idempotencyKey: newIdempotencyKey() }),
    onSuccess: (pass) => {
      client.setQueryData([...passesKey(orgId), 'detail', passId], pass);
      void client.invalidateQueries({ queryKey: passesKey(orgId) });
      void client.invalidateQueries({ queryKey: visitsKey(orgId) });
      // This phone's gate list drops the pass now; other gates at their next sync.
      refreshGateList().catch(() => undefined);
    },
  });
}

export function useResendPass(passId: string) {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (channel: InviteChannel) => api.passes.resend(passId, { channel }, { idempotencyKey: newIdempotencyKey() }),
    onSuccess: ({ pass }) => client.setQueryData([...passesKey(orgId), 'detail', passId], pass),
  });
}
