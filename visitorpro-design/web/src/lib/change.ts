import type { ReportRange } from '@/api/schema';

import { t } from '~/i18n';

/** The change on the period before, in words (never colour alone, and not judged good or bad). */
export function changeText(now: number, before: number, range: ReportRange): string {
  const than = t(`reports.than.${range}`);
  if (now === before) return t('reports.same', { than });
  const n = now - before;
  return t(n > 0 ? 'reports.up' : 'reports.down', { n: Math.abs(n), than });
}
