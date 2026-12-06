import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';

import { api } from '@/api';
import type { ReportRange } from '@/api/schema';
import { orgKey } from '@/lib/queryClient';
import { useSessionStore } from '@/store/session';

const useOrgId = () => useSessionStore((s) => s.orgId);

export function useReport(range: ReportRange, allowed: boolean) {
  const orgId = useOrgId();
  return useQuery({ queryKey: orgKey(orgId, 'reports', range), enabled: !!orgId && allowed, queryFn: () => api.reports.get(range), placeholderData: keepPreviousData });
}

/** The server makes the PDF and returns a signed link that expires in a minute. */
export function useExportReport() {
  return useMutation({ mutationFn: (range: ReportRange) => api.reports.export(range) });
}
