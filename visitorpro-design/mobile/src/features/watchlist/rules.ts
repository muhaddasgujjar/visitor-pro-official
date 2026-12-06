import { z } from 'zod';

import type { AddWatchlistInput, WatchlistReason } from '@/api/schema';
import { t, type TranslationKey } from '@/i18n';
import { formatCnicInput, isValidCnic } from '@/lib/validation';

export const WATCH_REASONS: { key: WatchlistReason; label: TranslationKey }[] = [
  { key: 'banned', label: 'watchlist.reason.banned' },
  { key: 'failed_id', label: 'watchlist.reason.failedId' },
  { key: 'safety', label: 'watchlist.reason.safety' },
  { key: 'other', label: 'watchlist.reason.other' },
];

/**
 * One field takes a name or an ID number (the canvas: "Add by name or CNIC"). Digits and dashes only
 * means an ID number; 13 digits are written as a CNIC (12345-1234567-1).
 */
export function parseWatchTarget(value: string): { name: string } | { idNumber: string } | null {
  const v = value.trim();
  if (!v) return null;
  if (/^[\d\s-]+$/.test(v)) {
    const digits = v.replace(/\D/g, '');
    return { idNumber: digits.length === 13 ? formatCnicInput(digits) : v.replace(/\s/g, '') };
  }
  return { name: v };
}

export function watchlistSchema() {
  return z
    .object({ target: z.string().trim(), reason: z.enum(['banned', 'failed_id', 'safety', 'other']).nullable(), note: z.string().trim() })
    .superRefine((v, ctx) => {
      const target = parseWatchTarget(v.target);
      if (!target) ctx.addIssue({ code: 'custom', path: ['target'], message: t('watchlist.targetRequired') });
      else if ('name' in target && target.name.length < 2) ctx.addIssue({ code: 'custom', path: ['target'], message: t('validation.name') });
      else if ('idNumber' in target && target.idNumber.replace(/\D/g, '').length === 13 && !isValidCnic(target.idNumber)) ctx.addIssue({ code: 'custom', path: ['target'], message: t('validation.cnic') });
      else if ('idNumber' in target && target.idNumber.replace(/\D/g, '').length < 5) ctx.addIssue({ code: 'custom', path: ['target'], message: t('register.idShort') });
      if (!v.reason) ctx.addIssue({ code: 'custom', path: ['reason'], message: t('watchlist.reasonRequired') });
      else if (v.reason === 'other' && v.note.length < 3) ctx.addIssue({ code: 'custom', path: ['note'], message: t('watchlist.noteRequired') });
    });
}
export type WatchlistForm = z.infer<ReturnType<typeof watchlistSchema>>;

export function toAddInput(v: WatchlistForm): AddWatchlistInput {
  const target = parseWatchTarget(v.target)!;
  return { ...target, reason: v.reason!, note: v.note.trim() || undefined };
}
