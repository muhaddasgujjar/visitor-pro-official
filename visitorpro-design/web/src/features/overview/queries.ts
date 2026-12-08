'use client';

import { useQuery } from '@tanstack/react-query';

import { can } from '@/lib/permissions';

import { usePollInterval, useSession, useSessionApi } from '~/components/providers';

/**
 * Overview data. Keys start with the organization, so switching organization never shows the last
 * one's data, and live events invalidate by prefix ([org, 'visits'], [org, 'summary']).
 */
export type LogTab = 'on_site' | 'expected' | 'left';

function useOrg() {
  return useSession((s) => s.orgId) ?? '';
}

export function useRole() {
  return useSession((s) => s.orgs.find((o) => o.id === s.orgId)?.role ?? null);
}

export function useSummary() {
  const { api } = useSessionApi();
  const org = useOrg();
  return useQuery({ queryKey: [org, 'summary'], queryFn: () => api.visits.summary(), refetchInterval: usePollInterval(), enabled: !!org });
}

export function useVisitCounts() {
  const { api } = useSessionApi();
  const org = useOrg();
  return useQuery({ queryKey: [org, 'visits', 'counts'], queryFn: () => api.visits.counts(), refetchInterval: usePollInterval(), enabled: !!org });
}

export const LOG_LIMIT = 50;

export function useVisitLog(tab: LogTab) {
  const { api } = useSessionApi();
  const org = useOrg();
  return useQuery({
    queryKey: [org, 'visits', 'list', tab],
    queryFn: () => api.visits.list({ status: tab, limit: LOG_LIMIT }),
    refetchInterval: usePollInterval(),
    enabled: !!org,
  });
}

/** Today's check-ins in two-hour bars: from the daily report, so only for roles that see reports. */
export function useTraffic() {
  const { api } = useSessionApi();
  const org = useOrg();
  const role = useRole();
  const allowed = !!role && can(role, 'reports.view');
  const query = useQuery({
    queryKey: [org, 'visits', 'traffic'],
    queryFn: () => api.reports.get('daily'),
    refetchInterval: usePollInterval(),
    enabled: !!org && allowed,
  });
  return { ...query, allowed };
}
