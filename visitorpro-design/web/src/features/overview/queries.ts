'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { ReportRange } from '@/api/schema';
import { can } from '@/lib/permissions';

import { usePollInterval, useRole, useSession, useSessionApi } from '~/components/providers';

/**
 * Overview data. Keys start with the organization, so switching organization never shows the last
 * one's data, and live events invalidate by prefix ([org, 'visits'], [org, 'summary']).
 */
export type LogTab = 'on_site' | 'expected' | 'left';

function useOrg() {
  return useSession((s) => s.orgId) ?? '';
}

export { useRole };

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

/** Check-ins from a report: today by two hours, the last 7 days, the last 30. Only for roles that see reports. */
export function useTraffic(range: ReportRange = 'daily') {
  const { api } = useSessionApi();
  const org = useOrg();
  const role = useRole();
  const allowed = !!role && can(role, 'reports.view');
  const query = useQuery({
    queryKey: [org, 'visits', 'traffic', range],
    queryFn: () => api.reports.get(range),
    refetchInterval: usePollInterval(),
    enabled: !!org && allowed,
  });
  return { ...query, allowed };
}

/** Checks a visitor in or out from the log, like the front desk does. */
export function useCheck() {
  const { api } = useSessionApi();
  const org = useOrg();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ visitId, action }: { visitId: string; action: 'check_in' | 'check_out' }) => {
      const opts = { idempotencyKey: crypto.randomUUID() };
      return action === 'check_in' ? api.visits.checkIn(visitId, {}, opts) : api.visits.checkOut(visitId, {}, opts);
    },
    // Also after an error: another device may have been first.
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: [org, 'visits'] });
      void qc.invalidateQueries({ queryKey: [org, 'summary'] });
    },
  });
}
