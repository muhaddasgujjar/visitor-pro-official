'use client';

import { useRef, useState, type KeyboardEvent } from 'react';

import { friendlyMessage } from '@/api/errors';
import type { Visit, VisitCounts } from '@/api/schema';
import { can } from '@/lib/permissions';

import { Avatar, Button, Card, Empty, ErrorState, Loading, StatusChip, cx } from '~/components/ui';
import { t } from '~/i18n';
import { time } from '~/lib/format';

import { LOG_LIMIT, useCheck, useRole, useVisitLog, type LogTab } from './queries';

const TABS: LogTab[] = ['on_site', 'expected', 'left'];

function shownTime(v: Visit, tab: LogTab) {
  return time(tab === 'expected' ? v.expectedAt : tab === 'left' ? v.outAt : v.inAt);
}

export function VisitorLog({ counts, live, onOpen }: { counts: VisitCounts | undefined; live: boolean; onOpen: (visitId: string) => void }) {
  const [tab, setTab] = useState<LogTab>('on_site');
  const log = useVisitLog(tab);
  const role = useRole();
  const check = useCheck();
  const mayCheck = !!role && can(role, 'visit.checkInOut') && tab !== 'left';
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  // Arrow keys move between tabs (WAI-ARIA tabs pattern).
  function onKey(e: KeyboardEvent, i: number) {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    const n = (i + d + TABS.length) % TABS.length;
    setTab(TABS[n]!);
    refs.current[n]?.focus();
  }

  const items = log.data?.items ?? [];
  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-4 p-5 pb-2">
        <div className="mr-auto">
          <h2 className="text-lg font-bold">{t('log.title')}</h2>
          <p className="text-[13px] font-semibold text-muted max-md:sr-only">{live ? t('log.subtitle') : t('log.polling')}</p>
        </div>
        <div role="tablist" aria-label={t('log.title')} className="flex gap-1 rounded-full bg-surface-tint p-1">
          {TABS.map((k, i) => (
            <button
              key={k}
              ref={(el) => {
                refs.current[i] = el;
              }}
              role="tab"
              id={`log-tab-${k}`}
              aria-selected={tab === k}
              aria-controls="log-panel"
              tabIndex={tab === k ? 0 : -1}
              onClick={() => setTab(k)}
              onKeyDown={(e) => onKey(e, i)}
              className={cx('min-h-10 rounded-full px-3 sm:px-4 text-sm font-bold', tab === k ? 'bg-primary text-white shadow-primary' : 'text-ink-soft hover:text-ink')}
            >
              {t(`log.tab.${k}`)}
              {counts && <span className="ml-1.5 tabular-nums">{counts[k]}</span>}
            </button>
          ))}
        </div>
      </div>
      <div role="tabpanel" id="log-panel" aria-labelledby={`log-tab-${tab}`}>
        {log.isPending ? (
          <Loading />
        ) : log.isError && !log.data ? (
          <ErrorState error={log.error} onRetry={() => void log.refetch()} />
        ) : items.length === 0 ? (
          <Empty>{t(`log.empty.${tab}`)}</Empty>
        ) : (
          <div className="overflow-x-auto px-3 pb-3 sm:px-5 sm:pb-4">
            {check.isError && (
              <p role="alert" className="mb-2 rounded-control bg-danger-soft p-3 text-sm font-semibold text-danger">
                {friendlyMessage(check.error)}
              </p>
            )}
            <table aria-label={t('log.title')} className="w-full md:min-w-[860px] border-separate border-spacing-y-2 text-left text-sm">
              <thead className="text-[13px] font-semibold text-muted max-md:sr-only">
                <tr>
                  <th scope="col" className="px-4 py-1">{t('log.col.visitor')}</th>
                  <th scope="col" className="px-3 py-1 max-md:hidden">{t('log.col.host')}</th>
                  <th scope="col" className="px-3 py-1 max-md:hidden">{t('log.col.purpose')}</th>
                  <th scope="col" className="px-3 py-1 max-md:hidden">{t(`log.col.time.${tab}`)}</th>
                  <th scope="col" className="px-3 py-1 max-md:hidden">{t('log.col.status')}</th>
                  <th scope="col" className="px-4 py-1">
                    <span className="sr-only">{t('log.col.actions')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((v) => (
                  <tr key={v.id} className="font-semibold [&>td]:border-y [&>td]:border-border [&>td]:bg-row [&>td]:transition-colors [&>td:first-child]:rounded-l-control [&>td:first-child]:border-l [&>td:last-child]:rounded-r-control [&>td:last-child]:border-r hover:[&>td]:bg-primary-soft/60">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={v.visitor.name} />
                        <div className="min-w-0 max-md:[&_p]:whitespace-normal max-md:[&_p]:[overflow-wrap:anywhere]">
                          <p className="truncate font-bold text-ink">{v.visitor.name}</p>
                          {v.visitor.company && <p className="truncate text-xs text-muted">{v.visitor.company}</p>}
                          {/* A phone has no room for the other columns: what the desk needs goes under the name. */}
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums text-ink-soft md:hidden">
                            <StatusChip status={v.status} />
                            {shownTime(v, tab)}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-ink-soft max-md:hidden">{v.hostName ?? '—'}</td>
                    <td className="px-3 py-3 text-ink-soft max-md:hidden">{v.purpose}</td>
                    <td className="px-3 py-3 tabular-nums text-ink-soft max-md:hidden">{shownTime(v, tab)}</td>
                    <td className="px-3 py-3 max-md:hidden">
                      <StatusChip status={v.status} />
                    </td>
                    <td className="px-4 py-3 max-md:pl-0">
                      <div className="flex justify-end gap-2 max-sm:flex-col">
                        {mayCheck && (
                          <Button
                            className="min-h-10 rounded-full px-4 text-[13px]"
                            disabled={check.isPending}
                            aria-label={t(tab === 'expected' ? 'log.checkInName' : 'log.checkOutName', { name: v.visitor.name })}
                            onClick={() => check.mutate({ visitId: v.id, action: tab === 'expected' ? 'check_in' : 'check_out' })}
                          >
                            {t(tab === 'expected' ? 'desk.checkIn' : 'desk.checkOut')}
                          </Button>
                        )}
                        <Button variant="soft" className="min-h-10 rounded-full px-4 text-[13px]" aria-label={t('visitors.open', { name: v.visitor.name })} onClick={() => onOpen(v.id)}>
                          {t('log.details')}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {log.data?.nextCursor && <p className="px-4 pt-1 text-xs font-semibold text-muted">{t('log.more', { n: LOG_LIMIT })}</p>}
          </div>
        )}
      </div>
    </Card>
  );
}
