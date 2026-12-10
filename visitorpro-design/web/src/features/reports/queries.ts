'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { ReportRange, UpdateReportScheduleInput } from '@/api/schema';

import { useSession, useSessionApi } from '~/components/providers';

function useOrg() {
  return useSession((s) => s.orgId) ?? '';
}

export function useReport(range: ReportRange) {
  const { api } = useSessionApi();
  const org = useOrg();
  return useQuery({ queryKey: [org, 'reports', range], queryFn: () => api.reports.get(range), enabled: !!org });
}

/** A signed URL that lasts 60 seconds: asked for on each click, never cached. */
export function useExportReport() {
  const { api } = useSessionApi();
  return useMutation({ mutationFn: (range: ReportRange) => api.reports.export(range) });
}

export function useSchedules() {
  const { api } = useSessionApi();
  const org = useOrg();
  return useQuery({ queryKey: [org, 'report-schedules'], queryFn: () => api.reports.schedules(), enabled: !!org });
}

export function useSaveSchedule() {
  const { api } = useSessionApi();
  const org = useOrg();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ range, input, key }: { range: ReportRange; input: UpdateReportScheduleInput; key: string }) =>
      api.reports.updateSchedule(range, input, { idempotencyKey: key }),
    onSettled: () => void qc.invalidateQueries({ queryKey: [org, 'report-schedules'] }),
  });
}
