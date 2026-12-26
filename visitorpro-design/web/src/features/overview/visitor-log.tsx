'use client';

import { useRef, useState, type KeyboardEvent } from 'react';

import type { Visit, VisitCounts } from '@/api/schema';

import { Avatar, Card, Empty, ErrorState, Loading, StatusChip, cx } from '~/components/ui';
import { t } from '~/i18n';
import { time } from '~/lib/format';

import { LOG_LIMIT, useVisitLog, type LogTab } from './queries';

const TABS: LogTab[] = ['on_site', 'expected', 'left'];

function shownTime(v: Visit, tab: LogTab) {
  return time(tab === 'expected' ? v.expectedAt : tab === 'left' ? v.outAt : v.inAt);
}

export function VisitorLog({ counts, live }: { counts: VisitCounts | undefined; live: boolean }) {
  const [tab, setTab] = useState<LogTab>('on_site');
  const log = useVisitLog(tab);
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
      <div className="flex flex-wrap items-center gap-4 p-5">
        <div className="mr-auto">
          <h2 className="text-lg font-bold">{t('log.title')}</h2>
          <p className="text-[13px] font-semibold text-muted">{live ? t('log.subtitle') : t('log.polling')}</p>
        </div>
        <div role="tablist" aria-label={t('log.title')} className="flex gap-1 rounded-control bg-surface-tint p-1">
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
              className={cx('min-h-10 rounded-[9px] px-3 sm:px-4 text-sm font-bold', tab === k ? 'bg-surface text-ink shadow-raised' : 'text-muted hover:text-ink')}
            >
              {t(`log.tab.${k}`)}
              {counts && <span className="ml-1.5 text-muted">{counts[k]}</span>}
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
          <div className="overflow-x-auto px-3 pb-3 sm:px-5 sm:pb-5">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead className="text-[13px] font-semibold text-muted [&_th]:bg-row [&_th:first-child]:rounded-l-control [&_th:last-child]:rounded-r-control">
                <tr>
                  <th scope="col" className="px-5 py-3">{t('log.col.visitor')}</th>
                  <th scope="col" className="px-3 py-3">{t('log.col.host')}</th>
                  <th scope="col" className="px-3 py-3">{t('log.col.purpose')}</th>
                  <th scope="col" className="px-3 py-3">{t(`log.col.time.${tab}`)}</th>
                  <th scope="col" className="px-5 py-3">{t('log.col.status')}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((v) => (
                  <tr key={v.id} className="border-t border-surface-tint font-semibold transition-colors hover:bg-row">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={v.visitor.name} />
                        <div className="min-w-0">
                          <p className="truncate font-bold text-ink">{v.visitor.name}</p>
                          {v.visitor.company && <p className="truncate text-xs text-muted">{v.visitor.company}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-ink-soft">{v.hostName ?? '—'}</td>
                    <td className="px-3 py-3 text-ink-soft">{v.purpose}</td>
                    <td className="px-3 py-3 tabular-nums text-ink-soft">{shownTime(v, tab)}</td>
                    <td className="px-5 py-3">
                      <StatusChip status={v.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {log.data?.nextCursor && <p className="border-t border-surface-tint px-5 py-3 text-xs font-semibold text-muted">{t('log.more', { n: LOG_LIMIT })}</p>}
          </div>
        )}
      </div>
    </Card>
  );
}
