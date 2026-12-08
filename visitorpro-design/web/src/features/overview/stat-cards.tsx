'use client';

import type { ReactNode } from 'react';

import type { Visit, VisitSummary } from '@/api/schema';

import { Card, cx } from '~/components/ui';
import { t } from '~/i18n';
import { time } from '~/lib/format';

function Stat({ label, value, note, tone = 'plain' }: { label: string; value: number; note: ReactNode; tone?: 'plain' | 'alert' }) {
  return (
    <Card className="flex flex-col gap-2 p-5">
      <p className="text-sm font-bold text-muted">{label}</p>
      <p className={cx('text-[34px] font-extrabold leading-none', tone === 'alert' && value > 0 ? 'text-danger' : 'text-ink')}>{value}</p>
      <p className="text-[13px] font-semibold text-muted">{note}</p>
    </Card>
  );
}

/** The next expected arrival from now on, if any. */
export function nextExpected(visits: Visit[] | undefined, now: Date): Visit | null {
  const upcoming = (visits ?? []).filter((v) => v.status === 'expected' && v.expectedAt && new Date(v.expectedAt) >= now);
  upcoming.sort((a, b) => new Date(a.expectedAt!).getTime() - new Date(b.expectedAt!).getTime());
  return upcoming[0] ?? null;
}

export function StatCards({ summary, expected, live }: { summary: VisitSummary; expected: Visit[] | undefined; live: boolean }) {
  const now = new Date();
  const next = nextExpected(expected, now);
  const pastDue = (expected ?? []).filter((v) => v.status === 'expected' && v.expectedAt && new Date(v.expectedAt) < now).length;
  const attention = summary.overstay + summary.pendingRequests + summary.openAlerts;
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Stat
        label={t('overview.onSite')}
        value={summary.onSite}
        note={
          <span className="inline-flex items-center gap-1.5">
            {live && <span className="h-2 w-2 animate-pulse rounded-full bg-success-accent" aria-hidden />}
            {summary.capacity ? t('overview.capacity', { n: summary.capacity }) : live ? t('overview.live') : t('log.polling')}
          </span>
        }
      />
      <Stat
        label={t('overview.leftToday')}
        value={summary.leftToday}
        note={summary.avgVisitMinutes === null ? t('overview.noCheckouts') : t('overview.avgVisit', { n: Math.round(summary.avgVisitMinutes) })}
      />
      <Stat
        label={t('overview.expected')}
        value={summary.expected}
        note={
          next
            ? t('overview.next', { name: next.visitor.name, time: time(next.expectedAt) })
            : pastDue > 0
              ? t(pastDue === 1 ? 'overview.pastDue.one' : 'overview.pastDue.other', { n: pastDue })
              : t('overview.noneExpected')
        }
      />
      <Stat
        label={t('overview.attention')}
        value={attention}
        tone="alert"
        note={
          attention === 0
            ? t('overview.allClear')
            : t('overview.attentionParts', { overstay: summary.overstay, requests: summary.pendingRequests, alerts: summary.openAlerts })
        }
      />
    </div>
  );
}
