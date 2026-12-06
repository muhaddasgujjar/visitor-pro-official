import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '@/api';
import type { EquipmentDirection, EquipmentPass, EquipmentTab } from '@/api/schema';
import { orgKey } from '@/lib/queryClient';
import { useSessionStore } from '@/store/session';

export const EQUIPMENT_PAGE_SIZE = 20;
const useOrgId = () => useSessionStore((s) => s.orgId);

/** Every equipment query of the active organization (the queue invalidates it after a sync). */
export const equipmentKey = (orgId: string | null) => orgKey(orgId, 'equipment');

export function useEquipmentCounts(q: string) {
  const orgId = useOrgId();
  return useQuery({ queryKey: [...equipmentKey(orgId), 'counts', q], enabled: !!orgId, queryFn: () => api.equipment.counts(q || undefined), placeholderData: keepPreviousData });
}

export function useEquipmentList(tab: EquipmentTab, q: string, direction: EquipmentDirection | null) {
  const orgId = useOrgId();
  return useInfiniteQuery({
    queryKey: [...equipmentKey(orgId), 'list', tab, q, direction],
    enabled: !!orgId,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      api.equipment.list({ tab, q: q || undefined, direction: direction ?? undefined, cursor: pageParam ?? undefined, limit: EQUIPMENT_PAGE_SIZE }),
    getNextPageParam: (last) => last.nextCursor,
  });
}

export function useEquipmentDetail(passId: string) {
  const orgId = useOrgId();
  return useQuery({ queryKey: [...equipmentKey(orgId), 'detail', passId], enabled: !!orgId, queryFn: () => api.equipment.get(passId) });
}

/** After a write: the pass, the lists and counts, and the linked visit (its check-out block). */
export function useEquipmentSaved() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return (pass: EquipmentPass) => {
    client.setQueryData([...equipmentKey(orgId), 'detail', pass.id], pass);
    void client.invalidateQueries({ queryKey: equipmentKey(orgId) });
    if (pass.visitId) void client.invalidateQueries({ queryKey: orgKey(orgId, 'visits') });
  };
}

/** Rule 1: the full driver ID only on an explicit tap; the server writes the audit entry. */
export function useRevealDriverId(passId: string) {
  return useMutation({ mutationFn: () => api.equipment.revealDriverId(passId) });
}

export function useReopen(passId: string) {
  const saved = useEquipmentSaved();
  return useMutation({
    mutationFn: (vars: { reason: string; key: string }) => api.equipment.reopen(passId, { reason: vars.reason }, { idempotencyKey: vars.key }),
    onSuccess: saved,
  });
}
