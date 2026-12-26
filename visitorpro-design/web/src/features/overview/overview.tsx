'use client';

import { useState } from 'react';

import type { ReportRange, VisitSummary } from '@/api/schema';

import { NavGlyph } from '~/components/nav-glyph';
import { useLiveConnected } from '~/components/providers';
import { Card, ErrorState, Loading, cx } from '~/components/ui';
import { VisitDrawer } from '~/features/visitors/visit-drawer';
import { t } from '~/i18n';
import { changeText } from '~/lib/change';

import { AreaChart } from './area-chart';
import { useSummary, useTraffic, useVisitCounts, useVisitLog } from './queries';
import { SideLists } from './side-lists';
import { StatCards } from './stat-cards';
import { StatusRing } from './status-ring';
import { TrafficChart } from './traffic-chart';
import { VisitorLog } from './visitor-log';

const RANGES: ReportRange[] = ['daily', 'weekly', 'monthly'];

const Tile = ({ icon }: { icon: 'chart' | 'people' }) => (
  <span aria-hidden className="flex h-10 w-10 flex-none items-center justify-center rounded-control border border-border bg-row text-ink">
    <NavGlyph icon={icon} />
  </span>
);

/** The site in three small numbers, under the first chart. */
function Facts({ summary }: { summary: VisitSummary }) {
  const facts: [string, number][] = [
    [t('today.staffOnDuty'), summary.staffOnDuty],
    [t('today.activePasses'), summary.activePasses],
    summary.capacity ? [t('overview.free'), Math.max(0, summary.capacity - summary.onSite)] : [t('today.pendingRequests'), summary.pendingRequests],
  ];
  return (
    <dl className="mt-5 grid grid-cols-3 divide-x divide-border rounded-control border border-border bg-row py-3">
      {facts.map(([label, n]) => (
        <div key={label} className="flex min-w-0 flex-col-reverse px-3 text-center">
          <dt className="text-xs font-semibold text-muted">{label}</dt>
          <dd className="text-lg font-bold leading-tight tabular-nums">{n}</dd>
        </div>
      ))}
    </dl>
  );
}

function Traffic({ summary }: { summary: VisitSummary }) {
  const [range, setRange] = useState<ReportRange>('daily');
  const traffic = useTraffic(range);
  return (
    <Card className="flex flex-col p-5 md:col-span-2 2xl:col-span-6 xl:col-span-6">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Tile icon="chart" />
        <h2 className="mr-auto text-lg font-bold">{t(`traffic.title.${range}`)}</h2>
        <div role="group" aria-label={t('reports.range')} className="flex rounded-full bg-surface-tint p-1">
          {RANGES.map((r) => (
            <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)} className={cx('min-h-9 rounded-full px-3 text-[13px] font-bold transition sm:px-4', range === r ? 'bg-primary text-white shadow-primary' : 'text-ink-soft hover:text-ink')}>
              {t(`traffic.range.${r}`)}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-auto">
        {traffic.isPending ? (
          <Loading className="h-[252px]" />
        ) : traffic.isError && !traffic.data ? (
          <ErrorState error={traffic.error} onRetry={() => void traffic.refetch()} />
        ) : (
          <TrafficChart
            bars={traffic.data.traffic}
            height={210}
            empty={t(range === 'daily' ? 'traffic.empty' : 'reports.chart.empty')}
            caption={t(range === 'daily' ? 'traffic.table' : 'reports.chart.table')}
            column={t(range === 'daily' ? 'traffic.col.time' : range === 'weekly' ? 'reports.col.day' : 'reports.col.from')}
          />
        )}
      </div>
      <Facts summary={summary} />
    </Card>
  );
}

function Week() {
  const week = useTraffic('weekly');
  const r = week.data;
  return (
    <Card className="flex flex-col p-5 xl:col-span-3">
      <div className="flex items-center gap-3">
        <Tile icon="people" />
        <div>
          <h2 className="text-lg font-bold leading-tight">{t('week.title')}</h2>
          <p className="text-[13px] font-semibold text-muted">{t('week.subtitle')}</p>
        </div>
      </div>
      {week.isPending ? (
        <Loading className="my-auto" />
      ) : !r ? (
        <ErrorState error={week.error} onRetry={() => void week.refetch()} />
      ) : (
        <>
          <p className="mt-4 text-[44px] font-bold leading-none tracking-[-0.04em] tabular-nums">{r.totals.visitors}</p>
          <p className="mt-2 mb-4 text-[13px] font-semibold text-muted">{changeText(r.totals.visitors, r.previous.visitors, 'weekly')}</p>
          <div className="flex flex-1 flex-col">
            <AreaChart points={r.traffic} caption={t('reports.chart.table')} column={t('reports.col.day')} />
          </div>
        </>
      )}
    </Card>
  );
}

export function Overview() {
  const live = useLiveConnected();
  const summary = useSummary();
  const counts = useVisitCounts();
  const expected = useVisitLog('expected');
  const { allowed: seesReports } = useTraffic('weekly');
  const [openId, setOpenId] = useState<string | null>(null);

  if (summary.isPending) return <Loading />;
  if (summary.isError && !summary.data) return <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />;

  return (
    <div className="flex flex-col gap-3 sm:gap-4">
      <StatCards summary={summary.data} expected={expected.data?.items} live={live} />
      <div className="grid gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-12">
        {seesReports ? (
          <>
            <Traffic summary={summary.data} />
            <Week />
          </>
        ) : (
          <div className="flex flex-col xl:col-span-6">
            <StatusRing summary={summary.data} />
            <Facts summary={summary.data} />
          </div>
        )}
        <SideLists expected={expected.data?.items ?? []} onOpen={setOpenId} className={seesReports ? 'xl:col-span-3' : 'xl:col-span-6'} />
      </div>
      <VisitorLog counts={counts.data} live={live} onOpen={setOpenId} />
      {openId && <VisitDrawer key={openId} visitId={openId} onClose={() => setOpenId(null)} />}
    </div>
  );
}
