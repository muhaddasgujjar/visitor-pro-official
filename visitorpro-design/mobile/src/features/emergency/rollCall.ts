import type { RollCall, RollCallEntry } from '@/api/schema';
import { t } from '@/i18n';
import type { MarkSafePayload, QueueItem } from '@/offline/types';

/** A roll-call row as the phone shows it: the server's list with this phone's unsynced marks on top. */
export type RollCallRow = RollCallEntry & { pending: boolean };

/** Marks made on this phone and waiting in the queue override the synced list (newest mark wins). */
export function mergeRollCall(rc: RollCall, queued: QueueItem[], myName: string): RollCallRow[] {
  const marks = new Map<string, QueueItem>();
  for (const q of queued) {
    if (q.kind !== 'markSafe' || q.status !== 'pending') continue;
    const p = q.payload as MarkSafePayload;
    if (p.eventId !== rc.eventId) continue;
    const prev = marks.get(p.visitId);
    if (!prev || prev.localAt <= q.localAt) marks.set(p.visitId, q);
  }
  return rc.entries.map((e) => {
    const q = marks.get(e.visitId);
    if (!q || (e.markedAt && e.markedAt > q.localAt)) return { ...e, pending: false };
    return { ...e, safe: (q.payload as MarkSafePayload).safe, markedByName: myName, markedAt: q.localAt, pending: true };
  });
}

export function accountedFor(rows: Pick<RollCallEntry, 'safe'>[]): { accounted: number; total: number } {
  return { accounted: rows.filter((r) => r.safe).length, total: rows.length };
}

const cell = (v: string | null | undefined) => {
  const s = v ?? '';
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** The exported list: one row per person on site, with who marked them safe and when (ISO time). */
export function rollCallCsv(rows: RollCallRow[]): string {
  const head = [t('emergency.csv.name'), t('emergency.csv.company'), t('emergency.csv.host'), t('emergency.csv.status'), t('emergency.csv.markedBy'), t('emergency.csv.markedAt')];
  const lines = rows.map((r) => [r.name, r.company, r.hostName, r.safe ? t('emergency.safe') : t('emergency.notYet'), r.safe ? r.markedByName : '', r.safe ? r.markedAt : ''].map(cell).join(','));
  return [head.map(cell).join(','), ...lines].join('\r\n') + '\r\n';
}

/** roll-call-2026-12-06-1042.csv, in the phone's time. */
export function csvFileName(startedAt: string): string {
  const d = new Date(startedAt);
  const p = (n: number) => String(n).padStart(2, '0');
  return `roll-call-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.csv`;
}
