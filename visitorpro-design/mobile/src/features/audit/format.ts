import { formatTime } from '@/features/visitors/format';
import { t } from '@/i18n';

/** The canvas audit rows: the time today, "Yesterday", or the date for anything older. */
export function auditTime(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (d.toDateString() === now.toDateString()) return formatTime(iso);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return t('audit.yesterday');
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
