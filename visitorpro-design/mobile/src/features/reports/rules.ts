import type { Report, ReportRange, ReportTotals } from '@/api/schema';
import type { TranslationKey } from '@/i18n';

export const RANGES: readonly ReportRange[] = ['daily', 'weekly', 'monthly'];

export type Delta = { text: string; tone: 'up' | 'down' | 'flat' };

/**
 * The change against the period before, as the canvas tiles show it: "+20%", "-50%", "0%".
 * Nothing to compare with (the period before had none): null, and the tile shows no change line.
 */
export function deltaOf(current: number, previous: number): Delta | null {
  if (previous === 0) return null;
  const pct = Math.round(((current - previous) / previous) * 100);
  if (pct === 0) return { text: '0%', tone: 'flat' };
  return pct > 0 ? { text: `+${pct}%`, tone: 'up' } : { text: `${pct}%`, tone: 'down' };
}

export type Tile = { key: keyof ReportTotals; label: TranslationKey; value: number; delta: Delta | null };

/** The four canvas tiles: total visitors, checked in, checked out and pending requests. */
export function tilesOf(report: Pick<Report, 'totals' | 'previous'>): Tile[] {
  const keys: [keyof ReportTotals, TranslationKey][] = [
    ['visitors', 'reports.tile.visitors'],
    ['checkedIn', 'reports.tile.checkedIn'],
    ['checkedOut', 'reports.tile.checkedOut'],
    ['pending', 'reports.tile.pending'],
  ];
  return keys.map(([key, label]) => ({ key, label, value: report.totals[key], delta: deltaOf(report.totals[key], report.previous[key]) }));
}

export type Bar = { label: string; count: number; height: number; peak: boolean };

/** Bar heights as a share of the busiest slot (0 to 1); the busiest is drawn in the primary colour. */
export function barsOf(traffic: Report['traffic']): Bar[] {
  const max = Math.max(0, ...traffic.map((b) => b.count));
  return traffic.map((b) => ({ label: b.label, count: b.count, height: max ? b.count / max : 0, peak: max > 0 && b.count === max }));
}
