'use client';

import { useEffect, useState } from 'react';

import type { Visit, VisitStatusFilter } from '@/api/schema';
import { can } from '@/lib/permissions';

import { useRole } from '~/components/providers';
import { Avatar, Button, Card, Empty, ErrorState, Loading, StatusChip, cx } from '~/components/ui';
import { t } from '~/i18n';
import { downloadText } from '~/lib/download';
import { dateTime, dayStart } from '~/lib/format';

import { useExportVisits, useFilterCounts, useVisitPage, type VisitFilters } from './queries';
import { VisitDrawer } from './visit-drawer';

const FILTERS: VisitStatusFilter[] = ['all', 'on_site', 'expected', 'left', 'overstay'];

/** The time a row is about: in, else expected, else out (the same time the date filter uses). */
function when(v: Visit) {
  return dateTime(v.inAt ?? v.expectedAt ?? v.outAt);
}

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

export function Visitors() {
  const role = useRole();
  const [status, setStatus] = useState<VisitStatusFilter>('all');
  const [search, setSearch] = useState('');
  const [fromDay, setFromDay] = useState('');
  const [toDay, setToDay] = useState('');
  // Cursors of the pages so far, for the filters they were read with; the last is the current page's
  // (undefined: the first page). Other filters start again at the first page.
  const [paging, setPaging] = useState<{ key: string; cursors: (string | undefined)[] }>({ key: '', cursors: [undefined] });
  const [openId, setOpenId] = useState<string | null>(null);
  const [exportedKey, setExportedKey] = useState<string | null>(null);

  const q = useDebounced(search.trim(), 300);
  const from = dayStart(fromDay) ?? undefined;
  // The end date is included: the window runs to the start of the next day.
  const to = dayStart(toDay, 1) ?? undefined;
  const badDates = !!from && !!to && from >= to;
  const filters: VisitFilters = { status, q, from: badDates ? undefined : from, to: badDates ? undefined : to };
  const filterKey = JSON.stringify(filters);

  const cursors = paging.key === filterKey ? paging.cursors : [undefined];
  const setCursors = (next: (c: (string | undefined)[]) => (string | undefined)[]) => setPaging({ key: filterKey, cursors: next(cursors) });
  const exported = exportedKey === filterKey;

  const cursor = cursors[cursors.length - 1];
  const page = useVisitPage(filters, cursor);
  const counts = useFilterCounts(filters);
  const exporter = useExportVisits();
  const canExport = !!role && can(role, 'reports.view');

  async function onExport() {
    setExportedKey(null);
    const csv = await exporter.mutateAsync(filters).catch(() => null);
    if (csv === null) return;
    downloadText(`visitors-${new Date().toISOString().slice(0, 10)}.csv`, csv);
    setExportedKey(filterKey);
  }

  const items = page.data?.items ?? [];
  return (
    <div className="flex flex-col gap-5">
      <Card className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-[260px] flex-1 flex-col gap-1 text-xs font-bold text-muted">
            {t('visitors.searchLabel')}
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('visitors.search')}
              maxLength={100}
              className="min-h-touch rounded-[14px] border border-border bg-surface px-3.5 text-[15px] font-semibold text-ink"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-muted">
            {t('visitors.from')}
            <input type="date" value={fromDay} onChange={(e) => setFromDay(e.target.value)} className="min-h-touch rounded-[14px] border border-border bg-surface px-3 font-semibold text-ink" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-muted">
            {t('visitors.to')}
            <input type="date" value={toDay} onChange={(e) => setToDay(e.target.value)} className="min-h-touch rounded-[14px] border border-border bg-surface px-3 font-semibold text-ink" />
          </label>
          {(fromDay || toDay) && (
            <Button
              variant="ghost"
              onClick={() => {
                setFromDay('');
                setToDay('');
              }}
            >
              {t('visitors.clearDates')}
            </Button>
          )}
          {canExport && (
            <Button variant="soft" onClick={() => void onExport()} disabled={exporter.isPending || badDates} className="ml-auto">
              {exporter.isPending ? t('visitors.exporting') : t('visitors.export')}
            </Button>
          )}
        </div>
        {badDates && (
          <p role="alert" className="text-sm font-bold text-danger">
            {t('visitors.badDates')}
          </p>
        )}
        {exporter.isError && <ErrorState error={exporter.error} className="p-2" />}
        {exported && (
          <p role="status" className="text-sm font-semibold text-success">
            {t('visitors.exported')}
          </p>
        )}
        <div role="group" aria-label={t('visitors.filters')} className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={status === f}
              onClick={() => setStatus(f)}
              className={cx(
                'min-h-10 rounded-chip px-3.5 text-sm font-bold transition',
                status === f ? 'bg-ink text-white' : 'bg-surface-tint text-ink-soft hover:text-ink',
              )}
            >
              {t(`visitors.filter.${f}`)}
              {counts.data && ' '}
              {counts.data && <span className={cx('ml-1.5', status === f ? 'text-white/70' : 'text-muted')}>{counts.data[f]}</span>}
            </button>
          ))}
        </div>
      </Card>

      <Card className="overflow-hidden">
        {page.isPending ? (
          <Loading />
        ) : page.isError && !page.data ? (
          <ErrorState error={page.error} onRetry={() => void page.refetch()} />
        ) : items.length === 0 ? (
          <Empty>{t('visitors.empty')}</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left text-sm" aria-busy={page.isFetching}>
              <thead className="bg-[#F7F9FE] text-xs font-extrabold uppercase tracking-[.6px] text-muted">
                <tr>
                  <th scope="col" className="px-5 py-3">{t('visitors.col.visitor')}</th>
                  <th scope="col" className="px-3 py-3">{t('visitors.col.phone')}</th>
                  <th scope="col" className="px-3 py-3">{t('visitors.col.host')}</th>
                  <th scope="col" className="px-3 py-3">{t('visitors.col.purpose')}</th>
                  <th scope="col" className="px-3 py-3">{t('visitors.col.when')}</th>
                  <th scope="col" className="px-3 py-3">{t('visitors.col.pass')}</th>
                  <th scope="col" className="px-5 py-3">{t('visitors.col.status')}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((v) => (
                  <tr key={v.id} className="cursor-pointer border-t border-surface-tint font-semibold hover:bg-[#F7F9FE]" onClick={() => setOpenId(v.id)}>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={v.visitor.name} />
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenId(v.id);
                            }}
                            aria-label={t('visitors.open', { name: v.visitor.name })}
                            className="truncate text-left font-bold text-ink underline-offset-2 hover:underline"
                          >
                            {v.visitor.name}
                          </button>
                          {v.visitor.company && <p className="truncate text-xs text-muted">{v.visitor.company}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 tabular-nums text-ink-soft">{v.visitor.phone}</td>
                    <td className="px-3 py-3 text-ink-soft">{v.hostName ?? '—'}</td>
                    <td className="px-3 py-3 text-ink-soft">{v.purpose}</td>
                    <td className="px-3 py-3 tabular-nums text-ink-soft">{when(v)}</td>
                    <td className="px-3 py-3 tabular-nums text-ink-soft">{v.passNumber ?? '—'}</td>
                    <td className="px-5 py-3">
                      <StatusChip status={v.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {(cursors.length > 1 || page.data?.nextCursor) && (
          <nav aria-label={t('visitors.page', { n: cursors.length })} className="flex items-center justify-end gap-3 border-t border-surface-tint px-5 py-3">
            <span className="mr-auto text-xs font-bold text-muted">{t('visitors.page', { n: cursors.length })}</span>
            <Button variant="ghost" disabled={cursors.length <= 1} onClick={() => setCursors((c) => c.slice(0, -1))}>
              {t('visitors.prev')}
            </Button>
            <Button
              variant="soft"
              disabled={!page.data?.nextCursor || page.isPlaceholderData}
              onClick={() => setCursors((c) => [...c, page.data!.nextCursor!])}
            >
              {t('visitors.next')}
            </Button>
          </nav>
        )}
      </Card>

      {openId && <VisitDrawer key={openId} visitId={openId} onClose={() => setOpenId(null)} />}
    </div>
  );
}
