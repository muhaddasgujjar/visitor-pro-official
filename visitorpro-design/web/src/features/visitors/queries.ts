'use client';

import { useMutation, useQuery, type Query } from '@tanstack/react-query';

import type { VisitStatusFilter } from '@/api/schema';

import { usePollInterval, useSession, useSessionApi } from '~/components/providers';

/** The visitors table's filters, as the API takes them (from/to are ISO times, to is exclusive). */
export type VisitFilters = { status: VisitStatusFilter; q: string; from?: string; to?: string };

export const PAGE_SIZE = 25;

/**
 * Keep the last page on screen while the next filter loads, but never across organizations: after a
 * switch the table shows loading, not the other organization's visitors.
 */
function sameOrg<T>(org: string) {
  return (prev: T | undefined, prevQuery: Query<T, Error, T, readonly unknown[]> | undefined) => (prevQuery?.queryKey[0] === org ? prev : undefined);
}

function useOrg() {
  return useSession((s) => s.orgId) ?? '';
}

/** Keys start with [org, 'visits'] so a live on-site change refreshes the table and its counts. */
export function useVisitPage(f: VisitFilters, cursor: string | undefined) {
  const { api } = useSessionApi();
  const org = useOrg();
  return useQuery({
    queryKey: [org, 'visits', 'table', f, cursor ?? null],
    queryFn: () => api.visits.list({ status: f.status, q: f.q || undefined, from: f.from, to: f.to, cursor, limit: PAGE_SIZE }),
    placeholderData: sameOrg(org),
    refetchInterval: usePollInterval(),
    enabled: !!org,
  });
}

export function useFilterCounts(f: VisitFilters) {
  const { api } = useSessionApi();
  const org = useOrg();
  return useQuery({
    queryKey: [org, 'visits', 'counts', { q: f.q, from: f.from, to: f.to }],
    queryFn: () => api.visits.counts({ q: f.q || undefined, from: f.from, to: f.to }),
    placeholderData: sameOrg(org),
    refetchInterval: usePollInterval(),
    enabled: !!org,
  });
}

export function useVisitDetail(visitId: string | null) {
  const { api } = useSessionApi();
  const org = useOrg();
  return useQuery({
    queryKey: [org, 'visits', 'detail', visitId],
    queryFn: () => api.visits.get(visitId!),
    enabled: !!org && !!visitId,
  });
}

/** Never cached: the full number lives only in the drawer's state, and each view is audited. */
export function useRevealId() {
  const { api } = useSessionApi();
  return useMutation({ mutationFn: (visitId: string) => api.visits.revealId(visitId) });
}

export function useExportVisits() {
  const { api } = useSessionApi();
  return useMutation({
    mutationFn: (f: VisitFilters) => api.visits.exportCsv({ status: f.status, q: f.q || undefined, from: f.from, to: f.to }),
  });
}
