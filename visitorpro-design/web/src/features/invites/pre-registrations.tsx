'use client';

import { Avatar, Card, Empty, ErrorState, Loading } from '~/components/ui';
import { t } from '~/i18n';
import { dateTime } from '~/lib/format';

import { BulkImport } from './bulk-import';
import { InviteForm } from './invite-form';
import { useUpcoming } from './queries';

function Upcoming() {
  const list = useUpcoming();
  const items = [...(list.data?.items ?? [])].sort((a, b) => (a.expectedAt ?? '').localeCompare(b.expectedAt ?? ''));
  return (
    <Card className="overflow-hidden">
      <h2 className="p-5 pb-3 text-[17px] font-extrabold">{t('invites.upcoming')}</h2>
      {list.isPending ? (
        <Loading />
      ) : list.isError && !list.data ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : items.length === 0 ? (
        <Empty>{t('invites.upcomingEmpty')}</Empty>
      ) : (
        <ul className="flex flex-col">
          {items.map((v) => (
            <li key={v.id} className="flex items-center gap-3 border-t border-surface-tint px-5 py-3 text-sm">
              <Avatar name={v.visitor.name} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold text-ink">{v.visitor.name}</p>
                <p className="truncate text-xs font-semibold text-muted">
                  {[v.hostName, v.purpose].filter(Boolean).join(' · ')}
                </p>
              </div>
              <div className="text-right">
                <p className="tabular-nums font-bold text-ink-soft">{dateTime(v.expectedAt)}</p>
                {v.passNumber && <p className="text-xs font-semibold text-muted">{v.passNumber}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function PreRegistrations() {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex min-w-0 flex-col gap-5">
        <InviteForm />
        <BulkImport />
      </div>
      <Upcoming />
    </div>
  );
}
