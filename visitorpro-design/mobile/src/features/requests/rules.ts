import { z } from 'zod';

import { t, type TranslationKey } from '@/i18n';

/** Why a request is declined: a chip, and a note when the chip is Other. The visitor sees this text. */
export type DeclineChip = 'host_unavailable' | 'not_expected' | 'missing_details' | 'other';
export const DECLINE_CHIPS: { key: DeclineChip; label: TranslationKey }[] = [
  { key: 'host_unavailable', label: 'requests.reason.hostUnavailable' },
  { key: 'not_expected', label: 'requests.reason.notExpected' },
  { key: 'missing_details', label: 'requests.reason.missingDetails' },
  { key: 'other', label: 'requests.reason.other' },
];

export const MIN_NOTE = 3;

export function declineSchema() {
  return z
    .object({ chip: z.enum(['host_unavailable', 'not_expected', 'missing_details', 'other']).nullable(), note: z.string().trim() })
    .superRefine((v, ctx) => {
      if (!v.chip && v.note.length < MIN_NOTE) ctx.addIssue({ code: 'custom', path: ['chip'], message: t('requests.reasonRequired') });
      else if (v.chip === 'other' && v.note.length < MIN_NOTE) ctx.addIssue({ code: 'custom', path: ['note'], message: t('requests.noteRequired') });
    });
}
export type DeclineForm = z.infer<ReturnType<typeof declineSchema>>;

/** The reason text sent to the server: the chip, with the note after it when there is one. */
export function declineReason(v: DeclineForm): string {
  const note = v.note.trim();
  if (!v.chip || v.chip === 'other') return note;
  const label = t(DECLINE_CHIPS.find((c) => c.key === v.chip)!.label);
  return note ? `${label}: ${note}` : label;
}
