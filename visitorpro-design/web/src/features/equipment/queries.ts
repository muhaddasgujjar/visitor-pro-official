'use client';

import { useMutation, useQuery, useQueryClient, type Query } from '@tanstack/react-query';

import type { EquipmentTab } from '@/api/schema';

import { usePollInterval, useSession, useSessionApi } from '~/components/providers';

export type EquipmentFilter = 'all' | EquipmentTab;
export type EquipmentFilters = { tab: EquipmentFilter; q: string };

export const PAGE_SIZE = 25;

function useOrg() {
  return useSession((s) => s.orgId) ?? '';
}

/** Keep the last page while the next filter loads, never across organizations. */
function sameOrg<T>(org: string) {
  return (prev: T | undefined, prevQuery: Query<T, Error, T, readonly unknown[]> | undefined) => (prevQuery?.queryKey[0] === org ? prev : undefined);
}

export function useEquipmentPage(f: EquipmentFilters, cursor: string | undefined) {
  const { api } = useSessionApi();
  const org = useOrg();
  return useQuery({
    queryKey: [org, 'equipment', 'table', f, cursor ?? null],
    queryFn: () => api.equipment.list({ tab: f.tab === 'all' ? undefined : f.tab, q: f.q || undefined, cursor, limit: PAGE_SIZE }),
    placeholderData: sameOrg(org),
    refetchInterval: usePollInterval(),
    enabled: !!org,
  });
}

export function useEquipmentCounts(q: string) {
  const { api } = useSessionApi();
  const org = useOrg();
  return useQuery({
    queryKey: [org, 'equipment', 'counts', q],
    queryFn: async () => {
      const c = await api.equipment.counts(q || undefined);
      return { ...c, all: c.out + c.verified + c.issues };
    },
    placeholderData: sameOrg(org),
    refetchInterval: usePollInterval(),
    enabled: !!org,
  });
}

export function useEquipmentPass(passId: string) {
  const { api } = useSessionApi();
  const org = useOrg();
  return useQuery({ queryKey: [org, 'equipment', 'detail', passId], queryFn: () => api.equipment.get(passId), enabled: !!org });
}

/** Never cached: the full number lives only in the panel's state, and each view is audited. */
export function useRevealDriverId() {
  const { api } = useSessionApi();
  return useMutation({ mutationFn: (passId: string) => api.equipment.revealDriverId(passId) });
}

export function useReopen() {
  const { api } = useSessionApi();
  const org = useOrg();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ passId, reason, key }: { passId: string; reason: string; key: string }) => api.equipment.reopen(passId, { reason }, { idempotencyKey: key }),
    onSuccess: (pass) => {
      qc.setQueryData([org, 'equipment', 'detail', pass.id], pass);
      void qc.invalidateQueries({ queryKey: [org, 'equipment'] });
    },
  });
}
