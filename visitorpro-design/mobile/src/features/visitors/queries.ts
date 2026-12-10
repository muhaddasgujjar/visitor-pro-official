import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '@/api';
import type { VisitStatusFilter } from '@/api/schema';
import { orgKey } from '@/lib/queryClient';
import { useSessionStore } from '@/store/session';

export const VISITS_PAGE_SIZE = 20;

const useOrgId = () => useSessionStore((s) => s.orgId);

/** Every visit query of the active organization starts with this key, so one invalidation refreshes them all. */
export const visitsKey = (orgId: string | null) => orgKey(orgId, 'visits');

export function useVisitSummary() {
  const orgId = useOrgId();
  return useQuery({ queryKey: [...visitsKey(orgId), 'summary'], enabled: !!orgId, queryFn: () => api.visits.summary() });
}

export function useVisitCounts(q: string) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: [...visitsKey(orgId), 'counts', q],
    enabled: !!orgId,
    queryFn: () => api.visits.counts(q || undefined),
    placeholderData: keepPreviousData,
  });
}

export function useVisitList(status: VisitStatusFilter, q: string) {
  const orgId = useOrgId();
  return useInfiniteQuery({
    queryKey: [...visitsKey(orgId), 'list', status, q],
    enabled: !!orgId,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => api.visits.list({ status, q: q || undefined, cursor: pageParam ?? undefined, limit: VISITS_PAGE_SIZE }),
    getNextPageParam: (last) => last.nextCursor,
  });
}

export function useVisitDetail(visitId: string) {
  const orgId = useOrgId();
  return useQuery({ queryKey: [...visitsKey(orgId), 'detail', visitId], enabled: !!orgId, queryFn: () => api.visits.get(visitId) });
}

export function useHosts() {
  const orgId = useOrgId();
  return useQuery({ queryKey: orgKey(orgId, 'hosts'), enabled: !!orgId, queryFn: () => api.visits.hosts() });
}

export function useOrgSettings() {
  const orgId = useOrgId();
  return useQuery({ queryKey: orgKey(orgId, 'settings'), enabled: !!orgId, queryFn: () => api.settings.get() });
}

/** Check in or out. The key is made once per tap, so a retry of the same tap is not counted twice (rule 4). */
export function useCheckInOut(visitId: string) {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ kind, idempotencyKey }: { kind: 'in' | 'out'; idempotencyKey: string }) =>
      kind === 'in' ? api.visits.checkIn(visitId, {}, { idempotencyKey }) : api.visits.checkOut(visitId, {}, { idempotencyKey }),
    onSettled: () => client.invalidateQueries({ queryKey: visitsKey(orgId) }),
  });
}

export function useRevealId(visitId: string) {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.visits.revealId(visitId),
    // The reveal is now on the timeline.
    onSuccess: () => client.invalidateQueries({ queryKey: [...visitsKey(orgId), 'detail', visitId] }),
  });
}

/** A 60-second signed URL for the visitor photo. Not ID data, so it loads with the screen; never kept after it. */
export function useVisitorPhoto(key: string | null) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: [...visitsKey(orgId), 'file', key],
    enabled: !!orgId && !!key,
    queryFn: () => api.files.get(key!),
    staleTime: 45_000,
    gcTime: 0,
  });
}

/** The ID image only on an explicit tap (rule 1): the API checks id.view and writes an audit entry. */
export function useIdImage(visitId: string, key: string | null) {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.files.get(key!),
    // The view is now on the timeline.
    onSuccess: () => client.invalidateQueries({ queryKey: [...visitsKey(orgId), 'detail', visitId] }),
  });
}
