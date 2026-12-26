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
    <Card className="p-5">
      <h2 className="text-[17px] font-extrabold">{t('traffic.title')}</h2>
      <p className="mb-4 text-[13px] font-semibold text-muted">{t('traffic.subtitle')}</p>
      {traffic.isPending ? (
        <Loading />
      ) : traffic.isError && !traffic.data ? (
        <ErrorState error={traffic.error} onRetry={() => void traffic.refetch()} />
      ) : (
        <TrafficChart bars={traffic.data.traffic} />
      )}
    </Card>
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
      <h2 className="mb-3 text-[17px] font-extrabold">{t('today.title')}</h2>
      <dl className="grid grid-cols-2 gap-2.5">
        {rows.map(([label, n]) => (
          <div key={label} className="flex flex-col-reverse justify-end gap-1 rounded-2xl border border-surface-tint bg-row p-3.5">
            <dt className="text-[13px] font-semibold text-muted">{label}</dt>
            <dd className="text-2xl font-bold leading-none tracking-tight tabular-nums">{n}</dd>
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
    <div className="flex flex-col gap-5">
      <StatCards summary={summary.data} expected={expected.data?.items} live={live} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <VisitorLog counts={counts.data} live={live} />
        <div className="flex flex-col gap-5">
          <Traffic />
          <Today summary={summary.data} />
        </div>
      </div>
    </div>
  );
}
