import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, newIdempotencyKey } from '@/api';
import type { Page, RequestDecisionInput, VisitorRequest } from '@/api/schema';
import { orgKey } from '@/lib/queryClient';
import { useSessionStore } from '@/store/session';

const useOrgId = () => useSessionStore((s) => s.orgId);
export const requestsKey = (orgId: string | null) => orgKey(orgId, 'requests');

/** `allowed`: only roles that decide requests load them (the screen shows not-allowed otherwise). */
export function useRequests(allowed: boolean) {
  const orgId = useOrgId();
  return useQuery({ queryKey: requestsKey(orgId), enabled: !!orgId && allowed, queryFn: () => api.requests.list({ limit: 50 }) });
}

type Decide = { requestId: string; input: RequestDecisionInput };

/**
 * Approve or decline. The card changes in place with the server's answer (no reload); it leaves the
 * list on the next refresh. The key is made once per tap, so a retry of the same tap is safe (rule 4).
 */
export function useDecide() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, input }: Decide) => api.requests.decide(requestId, input, { idempotencyKey: newIdempotencyKey() }),
    onSuccess: (decided) => {
      client.setQueryData<Page<VisitorRequest>>(requestsKey(orgId), (page) => (page ? { ...page, items: page.items.map((r) => (r.id === decided.id ? decided : r)) } : page));
      // Home's request count, the new expected visit and its pass.
      void client.invalidateQueries({ queryKey: orgKey(orgId, 'visits') });
      void client.invalidateQueries({ queryKey: orgKey(orgId, 'passes') });
    },
  });
}
