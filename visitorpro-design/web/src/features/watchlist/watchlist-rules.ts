/** The watchlist form's checks, the same as the API's (the server still has the last word). */
import type { AddWatchlistInput, WatchlistReason } from '@/api/schema';
import { isValidCnic } from '@/lib/validation';

import type { TranslationKey } from '~/i18n';

export const REASONS: WatchlistReason[] = ['banned', 'failed_id', 'safety', 'other'];

export type WatchDraft = { name: string; idNumber: string; reason: WatchlistReason; note: string };
export type WatchProblem = { field: keyof WatchDraft; message: TranslationKey };

export function checkWatch(d: WatchDraft): { input: AddWatchlistInput | null; problems: WatchProblem[] } {
  const name = d.name.trim();
  const idNumber = d.idNumber.trim();
  const note = d.note.trim();
  const problems: WatchProblem[] = [];
  if (!name && !idNumber) problems.push({ field: 'name', message: 'watchlist.err.who' });
  if (name && name.length < 2) problems.push({ field: 'name', message: 'watchlist.err.name' });
  if (idNumber && !isValidCnic(idNumber) && idNumber.length < 5) problems.push({ field: 'idNumber', message: 'watchlist.err.id' });
  if (d.reason === 'other' && !note) problems.push({ field: 'note', message: 'watchlist.err.note' });
  if (problems.length) return { input: null, problems };
  return { input: { name: name || undefined, idNumber: idNumber || undefined, reason: d.reason, note: note || undefined }, problems };
}
