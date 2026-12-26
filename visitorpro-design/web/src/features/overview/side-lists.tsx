'use client';

import Link from 'next/link';

import type { Visit } from '@/api/schema';

import { Avatar, Card, cx } from '~/components/ui';
import { AlertList } from '~/features/alerts/alerts';
import { t } from '~/i18n';
import { dateTime, time } from '~/lib/format';

/** Who comes next; when nobody is on the way, those most recently past their time. */
export function arrivals(visits: Visit[], now: Date, limit: number): { visit: Visit; late: boolean }[] {
  const rows = visits
    .filter((v) => v.status === 'expected' && v.expectedAt)
    .map((visit) => ({ visit, at: new Date(visit.expectedAt!).getTime(), late: new Date(visit.expectedAt!) < now }));
  const coming = rows.filter((r) => !r.late).sort((a, b) => a.at - b.at);
  const late = rows.filter((r) => r.late).sort((a, b) => b.at - a.at);
  return [...coming, ...late].slice(0, limit);
}

export function SideLists({ expected, onOpen, className }: { expected: Visit[]; onOpen: (visitId: string) => void; className?: string }) {
  const now = new Date();
  const rows = arrivals(expected, now, 3);
  return (
    <Card className={cx('flex flex-col p-5', className)}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{t('arrivals.title')}</h2>
        <Link href="/visitors" className="flex min-h-8 items-center text-[13px] font-bold text-primary hover:underline">
          {t('arrivals.all')}
        </Link>
      </div>
      {rows.length === 0 ? (
        <p className="py-3 text-sm font-semibold text-muted">{t('log.empty.expected')}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map(({ visit: v, late }) => (
            <li key={v.id}>
              <button type="button" onClick={() => onOpen(v.id)} className="flex w-full items-center gap-3 rounded-control border border-border bg-row p-2.5 text-left transition hover:border-primary/40 hover:bg-primary-soft">
                <Avatar name={v.visitor.name} size={38} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-ink">{v.visitor.name}</span>
                  <span className={cx('block truncate text-xs font-bold', late ? 'text-warning' : 'text-success')}>
                    {late ? t('arrivals.late', { time: dateTime(v.expectedAt) }) : t('arrivals.at', { time: time(v.expectedAt) })}
                  </span>
                </span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="flex-none text-muted">
                  <path d="m9 6 6 6-6 6" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      )}
      <h2 className="mt-5 mb-1 text-lg font-bold">{t('alerts.title')}</h2>
      <AlertList limit={2} />
    </Card>
  );
}
