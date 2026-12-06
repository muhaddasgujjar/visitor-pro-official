import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, ApiError, newIdempotencyKey } from '@/api';
import type { EmergencyStatus, RollCall } from '@/api/schema';
import { orgKey } from '@/lib/queryClient';
import { getCacheStore } from '@/offline/cacheStore';
import { useSessionStore } from '@/store/session';

/** Everyone sees the banner within this time when an emergency starts (and at once with push). */
export const EMERGENCY_POLL_MS = 15_000;

const useOrgId = () => useSessionStore((s) => s.orgId);
export const emergencyKey = (orgId: string | null) => orgKey(orgId, 'emergency');

export function useEmergencyStatus() {
  const orgId = useOrgId();
  const signedIn = useSessionStore((s) => s.status === 'signedIn');
  return useQuery({
    queryKey: [...emergencyKey(orgId), 'status'],
    enabled: !!orgId && signedIn,
    queryFn: () => api.emergency.status(),
    refetchInterval: EMERGENCY_POLL_MS,
  });
}

/** The roll call and whether it came from this phone (offline: the last synced list). */
export type RollCallView = { rollCall: RollCall; cached: boolean };

const who = () => {
  const s = useSessionStore.getState();
  return s.user && s.orgId ? { userId: s.user.id, orgId: s.orgId } : null;
};

export async function readCachedRollCall(): Promise<RollCall | null> {
  const w = who();
  return w ? (await getCacheStore()).read<RollCall>(w.userId, w.orgId, 'rollCall') : null;
}

export async function saveRollCall(rc: RollCall): Promise<void> {
  const w = who();
  if (w) await (await getCacheStore()).write(w.userId, w.orgId, 'rollCall', rc);
}

/**
 * Online: the live list, saved on the phone with its sync time. Without a connection: the last saved
 * list (it shows its sync time). 404 means no emergency is in progress.
 */
export function useRollCall() {
  const orgId = useOrgId();
  return useQuery({
    queryKey: [...emergencyKey(orgId), 'rollCall'],
    enabled: !!orgId,
    queryFn: async (): Promise<RollCallView | null> => {
      try {
        const rc = await api.emergency.rollCall();
        await saveRollCall(rc);
        return { rollCall: rc, cached: false };
      } catch (e) {
        if (e instanceof ApiError && e.code === 'not_found') return null;
        if (e instanceof ApiError && e.code !== 'network' && e.status < 500) throw e;
        const saved = await readCachedRollCall();
        if (saved && !saved.endedAt) return { rollCall: saved, cached: true };
        throw e;
      }
    },
    refetchInterval: EMERGENCY_POLL_MS,
  });
}

export function useStartEmergency() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.emergency.start({ idempotencyKey: newIdempotencyKey() }),
    onSuccess: async (rc) => {
      await saveRollCall(rc);
      client.setQueryData<RollCallView | null>([...emergencyKey(orgId), 'rollCall'], (): RollCallView => ({ rollCall: rc, cached: false }));
      client.setQueryData<EmergencyStatus>([...emergencyKey(orgId), 'status'], {
        active: true,
        eventId: rc.eventId,
        startedAt: rc.startedAt,
        startedByName: rc.startedByName,
        accounted: rc.entries.filter((e) => e.safe).length,
        total: rc.entries.length,
      });
      void client.invalidateQueries({ queryKey: orgKey(orgId, 'alerts') });
    },
  });
}

export function useAlertSecurity() {
  return useMutation({ mutationFn: () => api.emergency.alertSecurity({ idempotencyKey: newIdempotencyKey() }) });
}

export function useEndEmergency() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.emergency.end({ idempotencyKey: newIdempotencyKey() }),
    onSuccess: async (summary) => {
      await saveRollCall(summary);
      client.setQueryData([...emergencyKey(orgId), 'status'], { active: false, eventId: null, startedAt: null, startedByName: null, accounted: 0, total: 0 } satisfies EmergencyStatus);
      client.setQueryData([...emergencyKey(orgId), 'rollCall'], null);
    },
  });
}
