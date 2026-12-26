'use client';

import type { Visit, VisitSummary } from '@/api/schema';

import { NavGlyph } from '~/components/nav-glyph';
import { Stat } from '~/components/stat';
import { t } from '~/i18n';
import { time } from '~/lib/format';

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
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      <Stat
        label={t('overview.onSite')}
        value={summary.onSite}
        tone="feature"
        icon={<NavGlyph icon="people" />}
        share={summary.capacity ? summary.onSite / summary.capacity : undefined}
        note={
          <span className="inline-flex items-center gap-1.5">
            {live && <span className="h-2 w-2 animate-pulse rounded-full bg-success-bright" aria-hidden />}
            {summary.capacity ? t('overview.capacity', { n: summary.capacity }) : live ? t('overview.live') : t('log.polling')}
          </span>
        }
      />
      <Stat
        label={t('overview.leftToday')}
        value={summary.leftToday}
        icon={<NavGlyph icon="log" />}
        note={summary.avgVisitMinutes === null ? t('overview.noCheckouts') : t('overview.avgVisit', { n: Math.round(summary.avgVisitMinutes) })}
      />
      <Stat
        label={t('overview.expected')}
        value={summary.expected}
        icon={<NavGlyph icon="calendar" />}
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
        tone={attention > 0 ? 'alert' : 'plain'}
        icon={<NavGlyph icon="shield" />}
        note={
          attention === 0
            ? t('overview.allClear')
            : t('overview.attentionParts', { overstay: summary.overstay, requests: summary.pendingRequests, alerts: summary.openAlerts })
        }
      />
    </div>
  );
}
