'use client';

import type { VisitSummary } from '@/api/schema';

import { useLiveConnected } from '~/components/providers';
import { Card, ErrorState, Loading } from '~/components/ui';
import { t } from '~/i18n';

import { useSummary, useTraffic, useVisitCounts, useVisitLog } from './queries';
import { StatCards } from './stat-cards';
import { StatusRing } from './status-ring';
import { TrafficChart } from './traffic-chart';
import { VisitorLog } from './visitor-log';

function Traffic() {
  const traffic = useTraffic();
  if (!traffic.allowed) return null;
  return (
    <Card className="flex flex-col p-5 xl:col-span-2">
      <h2 className="text-lg font-bold">{t('traffic.title')}</h2>
      <p className="mb-4 text-[13px] font-semibold text-muted">{t('traffic.subtitle')}</p>
      <div className="mt-auto">
        {traffic.isPending ? (
          <Loading />
        ) : traffic.isError && !traffic.data ? (
          <ErrorState error={traffic.error} onRetry={() => void traffic.refetch()} />
        ) : (
          <TrafficChart bars={traffic.data.traffic} height={240} />
        )}
      </div>
    </Card>
  );
}

/** How full the site is, when the organization set a capacity. */
function Capacity({ onSite, capacity }: { onSite: number; capacity: number }) {
  return (
    <div className="mb-3">
      <p className="flex items-baseline justify-between text-sm font-semibold text-muted">
        <span>{t('overview.free')}</span>
        <span className="text-ink">
          <strong className="text-lg font-bold tabular-nums">{Math.max(0, capacity - onSite)}</strong> {t('overview.of', { n: capacity })}
        </span>
      </p>
      <span aria-hidden className="mt-2 block h-2.5 overflow-hidden rounded-full bg-surface-tint">
        <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.min(100, Math.round((onSite / capacity) * 100))}%` }} />
      </span>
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
    <Card className="p-5">
      <h2 className="mb-3 text-lg font-bold">{t('today.title')}</h2>
      {summary.capacity ? <Capacity onSite={summary.onSite} capacity={summary.capacity} /> : null}
      <dl className="flex flex-col">
        {rows.map(([label, n]) => (
          <div key={label} className="flex items-center justify-between gap-3 border-t border-surface-tint py-3 first:border-t-0 last:pb-0">
            <dt className="text-sm font-semibold text-ink-soft">{label}</dt>
            <dd className="text-base font-bold tabular-nums">{n}</dd>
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
    <div className="flex flex-col gap-3 sm:gap-4">
      <StatCards summary={summary.data} expected={expected.data?.items} live={live} />
      <div className="grid gap-3 sm:gap-4 xl:grid-cols-3">
        <Traffic />
        <StatusRing summary={summary.data} />
        <div className="xl:order-last">
          <Today summary={summary.data} />
        </div>
        <div className="min-w-0 xl:col-span-2">
          <VisitorLog counts={counts.data} live={live} />
        </div>
      </div>
    </div>
  );
}
