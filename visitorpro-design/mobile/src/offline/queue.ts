import { create } from 'zustand';

import { ApiError, newIdempotencyKey } from '@/api';
import { friendlyMessage } from '@/api/errors';
import { t, type TranslationKey } from '@/i18n';
import { dropPhoto } from '@/lib/photo';
import { queryClient } from '@/lib/queryClient';
import { useSessionStore } from '@/store/session';

import { openQueueDb } from './queueDb';
import { sendItem } from './send';
import type { EquipmentCreatePayload, EquipmentReturnPayload, NewQueueItem, QueueDb, QueueItem, QueueKind, RegisterPayload } from './types';

/**
 * The offline queue (rule 4). Check-in, check-out and walk-in registration are written here when the
 * phone is offline (or a live send loses the connection), kept in SQLite across restarts, and sent in
 * order when the connection returns. Each item keeps one idempotency key for every network retry, so
 * the server never applies it twice.
 */
type Notice = { id: number; text: string };
type QueueState = { items: QueueItem[]; loaded: boolean; syncing: boolean; notice: Notice | null };

export const useQueueStore = create<QueueState>(() => ({ items: [], loaded: false, syncing: false, notice: null }));

let dbPromise: Promise<QueueDb> | null = null;
const getDb = () => (dbPromise ??= openQueueDb());

async function reload(): Promise<void> {
  const items = await (await getDb()).all();
  useQueueStore.setState({ items, loaded: true });
}

/** Reads the queue from storage (app start). */
export const loadQueue = reload;

const currentUserId = () => useSessionStore.getState().user?.id ?? null;

export const kindLabel: Record<QueueKind, TranslationKey> = {
  checkIn: 'sync.kind.checkIn',
  checkOut: 'sync.kind.checkOut',
  register: 'sync.kind.register',
  markSafe: 'sync.kind.markSafe',
  equipmentCreate: 'sync.kind.equipmentCreate',
  equipmentReturn: 'sync.kind.equipmentReturn',
};

export async function enqueue(item: Omit<NewQueueItem, 'id' | 'userId'> & { userId?: string }): Promise<QueueItem> {
  const userId = item.userId ?? currentUserId();
  if (!userId) throw new Error('No signed-in user to queue for');
  const saved = await (await getDb()).insert({ ...item, userId, id: newIdempotencyKey() });
  await reload();
  return saved;
}

/** A failed send that may work later: no connection, a server error, or an expired session. */
function isTransient(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true;
  return error.code === 'network' || error.code === 'unauthorized' || error.status >= 500;
}

/** The photo files an item keeps on the phone; they are deleted once it syncs or is discarded. */
export function photosOf(item: Pick<QueueItem, 'kind' | 'payload'>): string[] {
  if (item.kind === 'register') {
    const p = item.payload as RegisterPayload;
    return [p.idPhoto?.uri, p.photo?.uri].filter((u): u is string => !!u);
  }
  if (item.kind === 'equipmentCreate') return (item.payload as EquipmentCreatePayload).photos.map((x) => x.uri);
  if (item.kind === 'equipmentReturn') {
    const uri = (item.payload as EquipmentReturnPayload).photo?.uri;
    return uri ? [uri] : [];
  }
  return [];
}

function notify(text: string) {
  const prev = useQueueStore.getState().notice;
  useQueueStore.setState({ notice: { id: (prev?.id ?? 0) + 1, text } });
}

let running: Promise<void> | null = null;

/**
 * Sends the signed-in user's pending items, oldest first. A lost connection stops the run and keeps
 * the order; a rejection from the server marks that item failed, tells the user why, and moves on.
 */
export function flushQueue(): Promise<void> {
  running ??= (async () => {
    useQueueStore.setState({ syncing: true });
    const db = await getDb();
    const touched = new Set<string>();
    try {
      for (;;) {
        const userId = currentUserId();
        const item = (await db.all()).find((i) => i.status === 'pending' && i.userId === userId);
        if (!item || useSessionStore.getState().status !== 'signedIn') break;
        try {
          await sendItem(item, (payload) => db.update(item.id, { payload }));
          await db.remove(item.id);
          photosOf(item).forEach((uri) => dropPhoto(uri));
          touched.add(item.orgId);
        } catch (error) {
          if (isTransient(error)) {
            await db.update(item.id, { attempts: item.attempts + 1 });
            break;
          }
          const code = error instanceof ApiError ? error.code : 'unknown';
          await db.update(item.id, { status: 'failed', attempts: item.attempts + 1, errorCode: code, errorMessage: friendlyMessage(error) });
          notify(t('sync.rejected', { action: t(kindLabel[item.kind]), name: item.label, reason: friendlyMessage(error) }));
          touched.add(item.orgId);
        }
        await reload();
      }
    } finally {
      await reload();
      useQueueStore.setState({ syncing: false });
      for (const orgId of touched) {
        void queryClient.invalidateQueries({ queryKey: ['org', orgId, 'visits'] });
        void queryClient.invalidateQueries({ queryKey: ['org', orgId, 'emergency'] });
        void queryClient.invalidateQueries({ queryKey: ['org', orgId, 'equipment'] });
      }
      running = null;
    }
  })();
  return running;
}

/**
 * Sends a failed item again. It gets a new idempotency key: the server answered the old one with a
 * rejection and would replay that answer.
 */
export async function retryItem(id: string): Promise<void> {
  await (await getDb()).update(id, { status: 'pending', errorCode: null, errorMessage: null, idempotencyKey: newIdempotencyKey() });
  await reload();
  await flushQueue();
}

/** Drops an item and the photos it kept on the phone. */
export async function discardItem(id: string): Promise<void> {
  const item = useQueueStore.getState().items.find((i) => i.id === id);
  await (await getDb()).remove(id);
  if (item) photosOf(item).forEach((uri) => dropPhoto(uri));
  await reload();
}

/** The signed-in user's items (another account on the same phone never sees or sends them). */
export function useMyQueue(): QueueItem[] {
  const userId = useSessionStore((s) => s.user?.id ?? null);
  const items = useQueueStore((s) => s.items);
  return userId ? items.filter((i) => i.userId === userId) : [];
}

/** Check-ins, check-outs and registrations waiting for a visit (roll-call marks are shown on the roll call). */
export function useQueuedFor(visitId: string): QueueItem[] {
  return useMyQueue().filter((i) => i.visitId === visitId && i.kind !== 'markSafe');
}

/** Roll-call marks made on this phone and not yet synced, for an emergency. */
export function useQueuedMarks(eventId: string | null): QueueItem[] {
  return useMyQueue().filter((i) => i.kind === 'markSafe' && (i.payload as { eventId?: string }).eventId === eventId);
}

/** Equipment passes issued on this phone and not yet synced, in the active organization. */
export function useQueuedEquipment(orgId: string | null): QueueItem[] {
  return useMyQueue().filter((i) => i.kind === 'equipmentCreate' && i.orgId === orgId);
}

/** Return checks for one pass waiting to sync. */
export function useQueuedReturns(passId: string): QueueItem[] {
  return useMyQueue().filter((i) => i.kind === 'equipmentReturn' && (i.payload as EquipmentReturnPayload).passId === passId);
}

/** Test and restart hook: forget everything held in memory; storage stays. */
export function resetQueueMemory(): void {
  dbPromise = null;
  running = null;
  useQueueStore.setState({ items: [], loaded: false, syncing: false, notice: null });
}
