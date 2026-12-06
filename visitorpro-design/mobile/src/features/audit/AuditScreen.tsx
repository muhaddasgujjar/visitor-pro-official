import { useInfiniteQuery, useMutation } from '@tanstack/react-query';
import { router, useCanGoBack } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { api } from '@/api';
import { friendlyMessage } from '@/api/errors';
import type { AuditEntry, AuditType } from '@/api/schema';
import { Avatar, Button, Card, Chip, EmptyState, ErrorState, LoadingState, NotAllowedState, Screen, Text, useToast } from '@/components/ui';
import { shareCsv } from '@/features/emergency/exportCsv';
import { t, type TranslationKey } from '@/i18n';
import { useIsOffline } from '@/lib/network';
import { can } from '@/lib/permissions';
import { orgKey } from '@/lib/queryClient';
import { useRole, useSessionStore } from '@/store/session';
import { spacing } from '@/theme';

import { auditTime } from './format';

export const AUDIT_PAGE_SIZE = 30;
type Filter = 'all' | AuditType;
const FILTERS: { key: Filter; label: TranslationKey }[] = [
  { key: 'all', label: 'audit.filter.all' },
  { key: 'id_access', label: 'audit.filter.id_access' },
  { key: 'passes', label: 'audit.filter.passes' },
  { key: 'admin', label: 'audit.filter.admin' },
];
const CATEGORY: Record<AuditType, TranslationKey> = { id_access: 'audit.filter.id_access', passes: 'audit.filter.passes', admin: 'audit.filter.admin' };

/**
 * Audit log (admin, FR-22): every ID view, pass and admin change, newest first, filtered by kind and
 * exported as CSV. The log is append-only: there is nothing to edit or delete here.
 */
export function AuditScreen() {
  const canGoBack = useCanGoBack();
  const role = useRole();
  const orgId = useSessionStore((s) => s.orgId);
  const allowed = !!role && can(role, 'audit.read');
  const [filter, setFilter] = useState<Filter>('all');
  const type = filter === 'all' ? undefined : filter;
  const toast = useToast();
  const offline = useIsOffline();
  const list = useInfiniteQuery({
    queryKey: orgKey(orgId, 'audit', filter),
    enabled: !!orgId && allowed,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => api.audit.list({ type, cursor: pageParam ?? undefined, limit: AUDIT_PAGE_SIZE }),
    getNextPageParam: (last) => last.nextCursor,
  });
  const exportCsv = useMutation({
    mutationFn: async () => {
      const csv = await api.audit.exportCsv(type);
      await shareCsv(`audit-log-${new Date().toISOString().slice(0, 10)}.csv`, csv, t('audit.export'));
    },
    onSuccess: () => toast.show(t('audit.exported'), 'success'),
    onError: (e) => toast.show(friendlyMessage(e), 'warning'),
  });
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <Screen
      title={t('audit.title')}
      onBack={canGoBack ? () => router.back() : () => router.replace('/home')}
      testID="audit-screen"
      footer={allowed ? <Button label={t('audit.export')} icon="download" onPress={() => exportCsv.mutate()} loading={exportCsv.isPending} disabled={offline || items.length === 0} testID="audit-export" /> : undefined}
    >
      {!allowed ? (
        <NotAllowedState />
      ) : (
        <>
          <Text variant="bodySmall" color="muted">
            {t('audit.body')}
          </Text>
          <View style={styles.chips}>
            {FILTERS.map((f) => (
              <Chip key={f.key} label={t(f.label)} selected={filter === f.key} onPress={() => setFilter(f.key)} />
            ))}
          </View>
          {list.isPending ? (
            <LoadingState />
          ) : list.error ? (
            <ErrorState error={list.error} onRetry={() => void list.refetch()} />
          ) : items.length === 0 ? (
            <EmptyState icon="list" title={t('audit.empty')} />
          ) : (
            <View style={styles.list} testID="audit-list">
              {items.map((a) => (
                <AuditRow key={a.id} entry={a} />
              ))}
              {list.hasNextPage ? <Button label={t('common.loadMore')} variant="line" loading={list.isFetchingNextPage} onPress={() => void list.fetchNextPage()} testID="audit-more" /> : null}
            </View>
          )}
        </>
      )}
    </Screen>
  );
}

function AuditRow({ entry: a }: { entry: AuditEntry }) {
  return (
    <Card testID={`audit-${a.id}`}>
      <View style={styles.row}>
        <Avatar name={a.actorName} size={40} />
        <View style={styles.flex}>
          <Text variant="bodyStrong">{a.summary}</Text>
          <Text variant="caption" color="muted">
            {t(CATEGORY[a.type])}
          </Text>
        </View>
        <Text variant="caption" color="muted">
          {auditTime(a.at)}
        </Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  list: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
