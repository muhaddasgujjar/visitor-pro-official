'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { CreateInviteInput } from '@/api/schema';

import { usePollInterval, useSession, useSessionApi } from '~/components/providers';
import { dayStart } from '~/lib/format';

function useOrg() {
  return useSession((s) => s.orgId) ?? '';
}

export function useHosts() {
  const { api } = useSessionApi();
  const org = useOrg();
  return useQuery({ queryKey: [org, 'hosts'], queryFn: () => api.visits.hosts(), enabled: !!org, staleTime: 60_000 });
}

/** Today's local date as "YYYY-MM-DD". */
function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Expected visitors from the start of today on: no-shows from earlier days are not "upcoming". */
export function useUpcoming() {
  const { api } = useSessionApi();
  const org = useOrg();
  const from = dayStart(today()) ?? undefined;
  return useQuery({
    queryKey: [org, 'visits', 'list', 'expected', from],
    queryFn: () => api.visits.list({ status: 'expected', from, limit: 50 }),
    refetchInterval: usePollInterval(),
    enabled: !!org,
  });
}

/** One invite. The key is kept per form or per CSV row, so trying again never books twice. */
export function useSendInvite() {
  const { api } = useSessionApi();
  const org = useOrg();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ input, key }: { input: CreateInviteInput; key: string }) => api.invites.create(input, { idempotencyKey: key }),
    onSettled: () => void qc.invalidateQueries({ queryKey: [org, 'visits'] }),
  });
}
