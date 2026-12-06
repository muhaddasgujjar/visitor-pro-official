import { useQueryClient } from '@tanstack/react-query';

import { api, ApiError, friendlyMessage, newIdempotencyKey } from '@/api';
import type { RollCall } from '@/api/schema';
import { useToast } from '@/components/ui';
import { t } from '@/i18n';
import { useIsOffline } from '@/lib/network';
import { enqueue } from '@/offline/queue';
import { useSessionStore } from '@/store/session';

import { emergencyKey, saveRollCall, type RollCallView } from './queries';

type Target = { eventId: string; visitId: string; name: string; safe: boolean };

/**
 * Marks a person safe (or back to not yet). Offline, or when the connection drops, the mark goes
 * through the offline queue with the time of the tap; the row shows it at once with a waiting badge.
 */
export function useMarkSafe() {
  const offline = useIsOffline();
  const toast = useToast();
  const client = useQueryClient();
  const orgId = useSessionStore((s) => s.orgId);

  return async (target: Target): Promise<'done' | 'queued' | 'failed'> => {
    if (!orgId) return 'failed';
    const idempotencyKey = newIdempotencyKey();
    const localAt = new Date().toISOString();
    const queue = async () => {
      await enqueue({ kind: 'markSafe', orgId, visitId: target.visitId, label: target.name, payload: { eventId: target.eventId, visitId: target.visitId, safe: target.safe }, idempotencyKey, localAt });
      return 'queued' as const;
    };
    if (offline) return queue();
    try {
      const rc: RollCall = await api.emergency.markSafe({ eventId: target.eventId, visitId: target.visitId, safe: target.safe, at: localAt }, { idempotencyKey });
      await saveRollCall(rc);
      client.setQueryData<RollCallView | null>([...emergencyKey(orgId), 'rollCall'], (): RollCallView => ({ rollCall: rc, cached: false }));
      void client.invalidateQueries({ queryKey: [...emergencyKey(orgId), 'status'] });
      return 'done';
    } catch (e) {
      if (e instanceof ApiError && (e.code === 'network' || e.status >= 500)) return queue();
      toast.show(e instanceof ApiError && e.code === 'emergency_ended' ? t('emergency.endedToast') : friendlyMessage(e), 'warning');
      void client.invalidateQueries({ queryKey: emergencyKey(orgId) });
      return 'failed';
    }
  };
}
