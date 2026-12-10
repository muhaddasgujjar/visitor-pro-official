'use client';

import { useState } from 'react';

import type { Report, ReportRange, ReportTotals } from '@/api/schema';

import { Button, Card, ChipGroup, ErrorState, Loading } from '~/components/ui';
import { t } from '~/i18n';

import { TrafficChart } from '../overview/traffic-chart';
import { useExportReport, useReport } from './queries';
import { Schedules } from './schedules';

const RANGES: readonly ReportRange[] = ['daily', 'weekly', 'monthly'];
const TILES: readonly (keyof ReportTotals)[] = ['visitors', 'checkedIn', 'checkedOut', 'pending'];

/** "3 Dec – 9 Dec" (to is exclusive); daily reads as today so far. */
export function periodText(r: Pick<Report, 'range' | 'from' | 'to'>): string {
  if (r.range === 'daily') return t('reports.period.daily');
  const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
  return `${day.format(new Date(r.from))} – ${day.format(new Date(Date.parse(r.to) - 1))}`;
}

/** The change on the period before, in words (never colour alone, and not judged good or bad). */
export function changeText(now: number, before: number, range: ReportRange): string {
  const than = t(`reports.than.${range}`);
  if (now === before) return t('reports.same', { than });
  const n = now - before;
  return t(n > 0 ? 'reports.up' : 'reports.down', { n: Math.abs(n), than });
}

function Tile({ label, value, note }: { label: string; value: number; note: string }) {
  return (
    <Card className="flex flex-col gap-2 p-5">
      <p className="text-sm font-bold text-muted">{label}</p>
      <p className="text-[34px] font-extrabold leading-none text-ink tabular-nums">{value}</p>
      <p className="text-[13px] font-semibold text-muted">{note}</p>
    </Card>
  );
}

function Download({ range }: { range: ReportRange }) {
  const exporter = useExportReport();
  async function onDownload() {
    // Opened now, while the click still counts as the user's: a window opened after the await is blocked.
    const w = window.open('', '_blank');
    const res = await exporter.mutateAsync(range).catch(() => null);
    if (!res) {
      w?.close();
      return;
    }
    if (w) {
      w.opener = null;
      w.location.href = res.url;
    } else {
      window.location.assign(res.url);
    }
  }
  return (
    <div className="flex flex-col items-end gap-1">
      <Button variant="soft" onClick={() => void onDownload()} disabled={exporter.isPending}>
        {exporter.isPending ? t('reports.downloading') : t('reports.download')}
      </Button>
      {exporter.isError && <ErrorState error={exporter.error} className="items-end p-0 text-right" />}
    </div>
  );
}

/** Daily bars start at 8 AM: check-ins before that count in the totals but not in the chart. */
export function uncharted(r: Report): number {
  if (r.range !== 'daily') return 0;
  return Math.max(0, r.totals.checkedIn - r.traffic.reduce((n, b) => n + b.count, 0));
}

export function Reports() {
  const [range, setRange] = useState<ReportRange>('daily');
  const report = useReport(range);
  const r = report.data;
  return (
    <div className="flex flex-col gap-5">
      <Card className="flex flex-wrap items-center gap-4 p-5">
        <ChipGroup label={t('reports.range')} options={RANGES} value={range} onChange={setRange} labelFor={(x) => t(`reports.range.${x}`)} />
        <p className="text-sm font-bold text-ink-soft">{r && r.range === range ? periodText(r) : null}</p>
        <div className="ml-auto">
          <Download range={range} />
        </div>
      </Card>

      {report.isPending ? (
        <Loading />
      ) : report.isError && !r ? (
        <ErrorState error={report.error} onRetry={() => void report.refetch()} />
      ) : r ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {TILES.map((k) => (
              <Tile key={k} label={t(`reports.tile.${k}`)} value={r.totals[k]} note={changeText(r.totals[k], r.previous[k], r.range)} />
            ))}
          </div>
          <Card className="p-6">
            <h2 className="text-lg font-extrabold">{t('reports.chart.title')}</h2>
            <p className="mb-5 text-sm font-semibold text-muted">{t(`reports.chart.${r.range}`)}</p>
            <TrafficChart
              bars={r.traffic}
              empty={t(r.range === 'daily' ? 'reports.chart.emptyDaily' : 'reports.chart.empty')}
              caption={t('reports.chart.table')}
              column={t(r.range === 'daily' ? 'traffic.col.time' : r.range === 'weekly' ? 'reports.col.day' : 'reports.col.from')}
            />
            {uncharted(r) > 0 && (
              <p className="mt-3 text-[13px] font-semibold text-muted">
                {t(uncharted(r) === 1 ? 'reports.chart.early.one' : 'reports.chart.early.other', { n: uncharted(r) })}
              </p>
            )}
          </Card>
        </>
      ) : null}

      <Schedules />
    </div>
  );
}
