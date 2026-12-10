'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import type { AuditFilters, AuditType } from '@/api/schema';

import { useSession, useSessionApi } from '~/components/providers';
import { Button, Card, ChipGroup, Empty, ErrorState, Loading, Pager, Tag } from '~/components/ui';
import { t } from '~/i18n';
import { downloadText } from '~/lib/download';
import { dateTime, dayStart } from '~/lib/format';
import { useCursorPaging, useDebounced } from '~/lib/hooks';

type TypeFilter = 'all' | AuditType;
const TYPES: readonly TypeFilter[] = ['all', 'id_access', 'passes', 'admin'];
const TONE = { id_access: 'warning', passes: 'primary', admin: 'muted' } as const;

export const AUDIT_PAGE_SIZE = 25;

function useOrg() {
  return useSession((s) => s.orgId) ?? '';
}

function useAuditPage(f: AuditFilters, cursor: string | undefined) {
  const { api } = useSessionApi();
  const org = useOrg();
  return useQuery({
    queryKey: [org, 'audit', f, cursor ?? null],
    queryFn: () => api.audit.list({ ...f, cursor, limit: AUDIT_PAGE_SIZE }),
    // Keep the last page while the next filter loads, but never another organization's.
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey[0] === org ? prev : undefined),
    enabled: !!org,
  });
}

export function Audit() {
  const { api } = useSessionApi();
  const [type, setType] = useState<TypeFilter>('all');
  const [search, setSearch] = useState('');
  const [fromDay, setFromDay] = useState('');
  const [toDay, setToDay] = useState('');
  const [exportedKey, setExportedKey] = useState<string | null>(null);

  const q = useDebounced(search.trim(), 300);
  const from = dayStart(fromDay) ?? undefined;
  // The end date is included: the window runs to the start of the next day.
  const to = dayStart(toDay, 1) ?? undefined;
  const badDates = !!from && !!to && from >= to;
  const filters: AuditFilters = {
    type: type === 'all' ? undefined : type,
    q: q || undefined,
    from: badDates ? undefined : from,
    to: badDates ? undefined : to,
  };
  const filterKey = JSON.stringify(filters);
  const paging = useCursorPaging(filterKey);
  const page = useAuditPage(filters, paging.cursor);
  const exporter = useMutation({ mutationFn: (f: AuditFilters) => api.audit.exportCsv(f) });

  async function onExport() {
    setExportedKey(null);
    const csv = await exporter.mutateAsync(filters).catch(() => null);
    if (csv === null) return;
    downloadText(`audit-log-${new Date().toISOString().slice(0, 10)}.csv`, csv);
    setExportedKey(filterKey);
  }

  const items = page.data?.items ?? [];
  const filtered = !!(filters.type || filters.q || filters.from || filters.to);
  return (
    <div className="flex flex-col gap-5">
      <Card className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-[260px] flex-1 flex-col gap-1 text-xs font-bold text-muted">
            {t('audit.searchLabel')}
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('audit.search')}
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
          <Button variant="soft" onClick={() => void onExport()} disabled={exporter.isPending || badDates} className="ml-auto">
            {exporter.isPending ? t('visitors.exporting') : t('audit.export')}
          </Button>
        </div>
        {badDates && (
          <p role="alert" className="text-sm font-bold text-danger">
            {t('visitors.badDates')}
          </p>
        )}
        {exporter.isError && <ErrorState error={exporter.error} className="p-2" />}
        {exportedKey === filterKey && (
          <p role="status" className="text-sm font-semibold text-success">
            {t('audit.exported')}
          </p>
        )}
        <ChipGroup label={t('audit.types')} options={TYPES} value={type} onChange={setType} labelFor={(x) => t(`audit.type.${x}`)} />
      </Card>

      <Card className="overflow-hidden">
        {page.isPending ? (
          <Loading />
        ) : page.isError && !page.data ? (
          <ErrorState error={page.error} onRetry={() => void page.refetch()} />
        ) : items.length === 0 ? (
          <Empty>{filtered ? t('audit.emptyFiltered') : t('audit.empty')}</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm" aria-busy={page.isFetching}>
              <thead className="bg-[#F7F9FE] text-xs font-extrabold uppercase tracking-[.6px] text-muted">
                <tr>
                  <th scope="col" className="px-5 py-3">{t('audit.col.when')}</th>
                  <th scope="col" className="px-3 py-3">{t('audit.col.who')}</th>
                  <th scope="col" className="px-3 py-3">{t('audit.col.what')}</th>
                  <th scope="col" className="px-5 py-3">{t('audit.col.type')}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((a) => (
                  <tr key={a.id} className="border-t border-surface-tint align-top font-semibold">
                    <td className="whitespace-nowrap px-5 py-3 tabular-nums text-ink-soft">{dateTime(a.at)}</td>
                    <td className="px-3 py-3 text-ink">{a.actorName || '—'}</td>
                    <td className="px-3 py-3">
                      <p className="text-ink">{a.summary}</p>
                      <p className="text-xs text-muted">{a.action}</p>
                    </td>
                    <td className="px-5 py-3">
                      <Tag tone={TONE[a.type]}>{t(`audit.type.${a.type}`)}</Tag>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager
          page={paging.page}
          hasNext={!!page.data?.nextCursor && !page.isPlaceholderData}
          onPrev={paging.prev}
          onNext={() => page.data?.nextCursor && paging.next(page.data.nextCursor)}
        />
      </Card>
    </div>
  );
}
