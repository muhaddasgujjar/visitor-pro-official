'use client';

import type { VisitSummary } from '@/api/schema';

import { useLiveConnected } from '~/components/providers';
import { Card, ErrorState, Loading } from '~/components/ui';
import { t } from '~/i18n';

import { useSummary, useTraffic, useVisitCounts, useVisitLog } from './queries';
import { StatCards } from './stat-cards';
import { TrafficChart } from './traffic-chart';
import { VisitorLog } from './visitor-log';

function Traffic() {
  const traffic = useTraffic();
  if (!traffic.allowed) return null;
  return (
    <Card className="flex flex-col p-5 md:col-span-2 xl:col-span-1">
      <h2 className="text-lg font-bold">{t('traffic.title')}</h2>
      <p className="mb-4 text-[13px] font-semibold text-muted">{t('traffic.subtitle')}</p>
      <div className="mt-auto rounded-[20px] bg-row p-4">
      {traffic.isPending ? (
        <Loading />
      ) : traffic.isError && !traffic.data ? (
        <ErrorState error={traffic.error} onRetry={() => void traffic.refetch()} />
      ) : (
        <TrafficChart bars={traffic.data.traffic} height={210} />
      )}
      </div>
    </Card>
  );
}

/** How full the site is, when the organization set a capacity. */
function Capacity({ onSite, capacity }: { onSite: number; capacity: number }) {
  return (
    <div className="mb-5">
      <p className="text-sm font-semibold text-muted">{t('overview.free')}</p>
      <p className="mt-1 text-[38px] font-semibold leading-tight tracking-[-0.045em] tabular-nums">{Math.max(0, capacity - onSite)}</p>
      <span aria-hidden className="mt-3 block h-3 overflow-hidden rounded-full bg-surface-tint">
        <span className="hatched block h-full rounded-full bg-primary" style={{ width: `${Math.min(100, Math.round((onSite / capacity) * 100))}%` }} />
      </span>
      <p className="mt-2 flex justify-between text-[13px] font-semibold text-muted">
        <span className="text-ink">{t('overview.used', { n: onSite })}</span>
        <span>{t('overview.of', { n: capacity })}</span>
      </p>
    </div>
  );
}

function Today({ summary }: { summary: VisitSummary }) {
  const rows: [string, number][] = [
    [t('today.staffOnDuty'), summary.staffOnDuty],
    [t('today.activePasses'), summary.activePasses],
    [t('today.pendingRequests'), summary.pendingRequests],
    [t('today.openAlerts'), summary.openAlerts],
  ];
  return (
    <Card className="flex flex-col p-5">
      <h2 className="mb-4 text-lg font-bold">{t('today.title')}</h2>
      {summary.capacity ? <Capacity onSite={summary.onSite} capacity={summary.capacity} /> : null}
      <dl className="mt-auto grid grid-cols-2 gap-2 rounded-[20px] bg-row p-2">
        {rows.map(([label, n]) => (
          <div key={label} className="flex flex-col-reverse justify-end gap-1 rounded-[14px] bg-surface p-3">
            <dt className="text-[13px] font-semibold text-muted">{label}</dt>
            <dd className="text-xl font-bold leading-none tracking-tight tabular-nums">{n}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

export function Overview() {
  const live = useLiveConnected();
  const summary = useSummary();
  const counts = useVisitCounts();
  const expected = useVisitLog('expected');

  if (summary.isPending) return <Loading />;
  if (summary.isError && !summary.data) return <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:auto-cols-fr xl:grid-flow-col xl:grid-cols-none">
        <Today summary={summary.data} />
        <StatCards summary={summary.data} expected={expected.data?.items} live={live} />
        <Traffic />
      </div>
      <VisitorLog counts={counts.data} live={live} />
    </div>
  );
}
