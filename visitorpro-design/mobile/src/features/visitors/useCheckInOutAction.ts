import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { api, ApiError, friendlyMessage, newIdempotencyKey } from '@/api';
import { useToast } from '@/components/ui';
import { t } from '@/i18n';
import { useIsOffline } from '@/lib/network';
import { enqueue } from '@/offline/queue';
import { useActiveOrg } from '@/store/session';

import { visitsKey } from './queries';

export type CheckKind = 'in' | 'out';
export type CheckOutcome = 'done' | 'queued' | 'failed';
type Target = { visitId: string; orgId: string; name: string };

/**
 * Check in or out, live or through the offline queue (rule 4), from the visitor screen or a scan.
 * One idempotency key per tap: a retry of the same tap, live or queued, is not counted twice. The gate
 * is the member's site, so the server records where it happened (FR-13).
 */
export function useCheckInOutAction() {
  const offline = useIsOffline();
  const toast = useToast();
  const client = useQueryClient();
  const org = useActiveOrg();
  const key = useRef(newIdempotencyKey());
  const [busy, setBusy] = useState(false);

  const run = async (kind: CheckKind, target: Target): Promise<CheckOutcome> => {
    const idempotencyKey = key.current;
    const localAt = new Date().toISOString();
    const gate = org?.siteId ?? undefined;
    const next = () => (key.current = newIdempotencyKey());
    // Offline, or the connection dropped mid-send: queue it with the same key and the time of the tap.
    const queue = async (): Promise<CheckOutcome> => {
      await enqueue({ kind: kind === 'in' ? 'checkIn' : 'checkOut', orgId: target.orgId, visitId: target.visitId, label: target.name, payload: { visitId: target.visitId, gate }, idempotencyKey, localAt });
      next();
      toast.show(t('sync.savedToast', { name: target.name }));
      return 'queued';
    };
    if (offline) return queue();
    setBusy(true);
    try {
      const send = kind === 'in' ? api.visits.checkIn : api.visits.checkOut;
      await send(target.visitId, { gate }, { idempotencyKey });
      next();
      toast.show(t(kind === 'in' ? 'visit.checkedInToast' : 'visit.checkedOutToast', { name: target.name }));
      return 'done';
    } catch (e) {
      if (e instanceof ApiError && e.code === 'network') return queue();
      next();
      toast.show(e instanceof ApiError && e.code === 'equipment_open' ? t('visit.equipmentOpenToast') : friendlyMessage(e), 'warning');
      return 'failed';
    } finally {
      setBusy(false);
      void client.invalidateQueries({ queryKey: visitsKey(target.orgId) });
    }
  };

  return { run, busy };
}
