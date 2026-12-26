'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Alert } from '@/api/schema';

import { usePollInterval, useSession, useSessionApi } from '~/components/providers';
import { ErrorState, Loading, cx } from '~/components/ui';
import { t } from '~/i18n';
import { dateTime } from '~/lib/format';

const LIMIT = 20;

/** The newest alerts this person may see, read and unread. */
export function useAlerts() {
  const { api } = useSessionApi();
  const org = useSession((s) => s.orgId) ?? '';
  return useQuery({ queryKey: [org, 'alerts'], queryFn: () => api.alerts.list({ limit: LIMIT }), refetchInterval: usePollInterval(), enabled: !!org });
}

export function useMarkAllRead() {
  const { api } = useSessionApi();
  const org = useSession((s) => s.orgId) ?? '';
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.alerts.markAllRead(),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: [org, 'alerts'] });
      void qc.invalidateQueries({ queryKey: [org, 'summary'] });
    },
  });
}

const dot = (a: Alert) => (a.type === 'request' ? 'bg-primary' : a.type === 'unreturned' || a.type === 'mismatch' ? 'bg-expected' : 'bg-danger');

export function AlertList({ limit = LIMIT }: { limit?: number }) {
  const alerts = useAlerts();
  if (alerts.isPending) return <Loading className="p-4" />;
  if (alerts.isError && !alerts.data) return <ErrorState error={alerts.error} onRetry={() => void alerts.refetch()} className="p-3" />;
  const items = [...(alerts.data?.items ?? [])].sort((a, b) => Number(!!a.readAt) - Number(!!b.readAt)).slice(0, limit);
  if (items.length === 0) return <p className="py-3 text-sm font-semibold text-muted">{t('alerts.none')}</p>;
  return (
    <ul className="flex flex-col">
      {items.map((a) => (
        <li key={a.id} className="flex gap-2.5 border-t border-border py-2.5 first:border-t-0">
          <span aria-hidden className={cx('mt-1.5 h-2 w-2 flex-none rounded-full', a.readAt ? 'bg-border-strong' : dot(a))} />
          <div className="min-w-0">
            <p className={cx('text-sm', a.readAt ? 'font-semibold text-ink-soft' : 'font-bold text-ink')}>
              {!a.readAt && <span className="sr-only">{t('alerts.unread')} </span>}
              {a.title}
            </p>
            <p className="line-clamp-2 text-xs font-semibold text-muted">{a.body}</p>
            <p className="mt-0.5 text-xs font-semibold text-muted">{dateTime(a.at)}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
