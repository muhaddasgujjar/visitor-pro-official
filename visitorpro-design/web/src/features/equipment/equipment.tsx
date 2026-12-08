'use client';

import { useState } from 'react';

import { Card, ChipGroup, Empty, ErrorState, Loading, Pager } from '~/components/ui';
import { t } from '~/i18n';
import { dateTime } from '~/lib/format';
import { useCursorPaging, useDebounced } from '~/lib/hooks';

import { EquipmentDrawer } from './equipment-drawer';
import { useEquipmentCounts, useEquipmentPage, type EquipmentFilter } from './queries';
import { EquipmentStatusTag, itemSummary } from './status';

const TABS: EquipmentFilter[] = ['all', 'out', 'verified', 'issues'];

export function Equipment() {
  const [tab, setTab] = useState<EquipmentFilter>('out');
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const q = useDebounced(search.trim(), 300);
  const filters = { tab, q };
  const paging = useCursorPaging(JSON.stringify(filters));
  const page = useEquipmentPage(filters, paging.cursor);
  const counts = useEquipmentCounts(q);
  const items = page.data?.items ?? [];

  return (
    <div className="flex flex-col gap-5">
      <Card className="flex flex-col gap-4 p-5">
        <label className="flex flex-col gap-1 text-xs font-bold text-muted">
          {t('equipment.searchLabel')}
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('equipment.search')}
            maxLength={100}
            className="min-h-touch rounded-[14px] border border-border bg-surface px-3.5 text-[15px] font-semibold text-ink"
          />
        </label>
        <ChipGroup label={t('equipment.filters')} options={TABS} value={tab} onChange={setTab} labelFor={(f) => t(`equipment.tab.${f}`)} counts={counts.data} />
        <p className="text-xs font-semibold text-muted">{t('equipment.appNote')}</p>
      </Card>

      <Card className="overflow-hidden">
        {page.isPending ? (
          <Loading />
        ) : page.isError && !page.data ? (
          <ErrorState error={page.error} onRetry={() => void page.refetch()} />
        ) : items.length === 0 ? (
          <Empty>{t('equipment.empty')}</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-left text-sm" aria-busy={page.isFetching}>
              <thead className="bg-[#F7F9FE] text-xs font-extrabold uppercase tracking-[.6px] text-muted">
                <tr>
                  <th scope="col" className="px-5 py-3">{t('equipment.col.pass')}</th>
                  <th scope="col" className="px-3 py-3">{t('equipment.col.driver')}</th>
                  <th scope="col" className="px-3 py-3">{t('equipment.col.vehicle')}</th>
                  <th scope="col" className="px-3 py-3">{t('equipment.col.items')}</th>
                  <th scope="col" className="px-3 py-3">{t('equipment.col.direction')}</th>
                  <th scope="col" className="px-3 py-3">{t('equipment.col.created')}</th>
                  <th scope="col" className="px-5 py-3">{t('equipment.col.status')}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((p) => (
                  <tr key={p.id} className="cursor-pointer border-t border-surface-tint font-semibold hover:bg-[#F7F9FE]" onClick={() => setOpenId(p.id)}>
                    <td className="px-5 py-3">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenId(p.id);
                        }}
                        aria-label={t('equipment.open', { number: p.number })}
                        className="font-bold tabular-nums text-ink underline-offset-2 hover:underline"
                      >
                        {p.number}
                      </button>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-bold text-ink">{p.driverName}</p>
                      <p className="text-xs tabular-nums text-muted">{p.phone}</p>
                    </td>
                    <td className="px-3 py-3 text-ink-soft">
                      <p className="tabular-nums">{p.plate}</p>
                      <p className="text-xs text-muted">{p.vehicleType}</p>
                    </td>
                    <td className="max-w-[260px] truncate px-3 py-3 text-ink-soft" title={itemSummary(p)}>
                      {itemSummary(p)}
                    </td>
                    <td className="px-3 py-3 text-ink-soft">{t(`equipment.direction.${p.direction}`)}</td>
                    <td className="px-3 py-3 tabular-nums text-ink-soft">{dateTime(p.createdAt)}</td>
                    <td className="px-5 py-3">
                      <EquipmentStatusTag status={p.status} />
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

      {openId && <EquipmentDrawer key={openId} passId={openId} onClose={() => setOpenId(null)} />}
    </div>
  );
}
