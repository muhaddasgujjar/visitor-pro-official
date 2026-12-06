import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Alert, AlertType } from '@/api/schema';
import { Button, Card, Chip, EmptyState, ErrorState, Icon, LoadingState, OfflineBanner, Text, useToast, type IconName } from '@/components/ui';
import { formatWhen } from '@/features/visitors/format';
import { t, type TranslationKey } from '@/i18n';
import { hrefForTarget } from '@/lib/alertLinks';
import { useIsOffline } from '@/lib/network';
import { colors, radius, spacing } from '@/theme';
import { listTuning } from '@/lib/lists';

import { readPermission, requestPushPermission, usePushStore } from './push';
import { ALERTS_PAGE_SIZE, useAlertList, useMarkAllRead, useMarkRead, useUnreadCount } from './queries';

type Look = { icon: IconName; color: 'danger' | 'warning' | 'primaryDark'; bg: string; label: TranslationKey };
export const ALERT_LOOK: Record<AlertType, Look> = {
  overstay: { icon: 'clock', color: 'warning', bg: colors.warningSoft, label: 'alerts.type.overstay' },
  watchlist: { icon: 'shield', color: 'danger', bg: colors.dangerSoft, label: 'alerts.type.watchlist' },
  mismatch: { icon: 'briefcase', color: 'warning', bg: colors.warningSoft, label: 'alerts.type.mismatch' },
  emergency: { icon: 'warning', color: 'danger', bg: colors.dangerSoft, label: 'alerts.type.emergency' },
  request: { icon: 'mail', color: 'primaryDark', bg: colors.primarySoft, label: 'alerts.type.request' },
  unreturned: { icon: 'truck', color: 'warning', bg: colors.warningSoft, label: 'alerts.type.unreturned' },
};

/** Alerts for the member: overstays, watchlist matches, equipment mismatches, emergencies and requests. */
export function AlertsScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const offline = useIsOffline();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const list = useAlertList(unreadOnly);
  const count = useUnreadCount();
  const markRead = useMarkRead();
  const markAll = useMarkAllRead();
  const [refreshing, setRefreshing] = useState(false);
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const unread = count.data?.unread ?? 0;

  const open = (a: Alert) => {
    if (!a.readAt) markRead.mutate(a.id);
    router.push(hrefForTarget(a.target) as never);
  };
  const readAll = () =>
    markAll.mutate(undefined, {
      onSuccess: () => toast.show(t('alerts.allRead'), 'success'),
      onError: () => toast.show(t(offline ? 'states.offlineForm' : 'alerts.readAllFailed'), 'warning'),
    });

  const empty = () => {
    if (list.isPending) return <LoadingState />;
    if (list.error) return <ErrorState error={list.error} onRetry={() => void list.refetch()} />;
    return unreadOnly ? <EmptyState icon="check" title={t('alerts.noUnread')} /> : <EmptyState icon="bell" title={t('alerts.empty')} body={t('alerts.emptyBody')} />;
  };

  return (
    <View style={[styles.flex, { paddingTop: insets.top + spacing.md }]} testID="alerts-screen">
      <View style={styles.head}>
        <View style={styles.titleRow}>
          <Text variant="display" accessibilityRole="header" style={styles.flex1}>
            {t('alerts.title')}
          </Text>
          {unread > 0 ? (
            <Button label={t('alerts.markAll')} size="medium" variant="soft" icon="check" fullWidth={false} loading={markAll.isPending} onPress={readAll} testID="alerts-read-all" />
          ) : null}
        </View>
        <OfflineBanner />
        <PushCard />
        <View style={styles.chips}>
          <Chip label={t('alerts.filter.all')} selected={!unreadOnly} onPress={() => setUnreadOnly(false)} />
          <Chip label={t('alerts.filter.unread')} count={unread} selected={unreadOnly} onPress={() => setUnreadOnly(true)} />
        </View>
      </View>
      <FlatList
        {...listTuning}
        data={items}
        keyExtractor={(a) => a.id}
        initialNumToRender={ALERTS_PAGE_SIZE}
        renderItem={({ item }) => <AlertRow alert={item} onPress={() => open(item)} />}
        contentContainerStyle={[styles.list, { paddingBottom: 120 + insets.bottom }]}
        ListEmptyComponent={empty}
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
        }}
        ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator color={colors.primary} style={styles.more} /> : undefined}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void Promise.all([list.refetch(), count.refetch()]).finally(() => setRefreshing(false));
            }}
            tintColor={colors.primary}
          />
        }
        testID="alerts-list"
      />
    </View>
  );
}

function AlertRow({ alert: a, onPress }: { alert: Alert; onPress: () => void }) {
  const look = ALERT_LOOK[a.type];
  const unread = !a.readAt;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(unread ? 'alerts.rowUnread' : 'alerts.rowRead', { title: a.title })}
      onPress={onPress}
      style={({ pressed }) => [styles.row, unread && styles.rowUnread, pressed && styles.pressed]}
      testID={`alert-${a.id}`}
    >
      <View style={[styles.icon, { backgroundColor: look.bg }]}>
        <Icon name={look.icon} size={22} color={look.color} />
      </View>
      <View style={styles.flex1}>
        <Text variant="micro" color={look.color}>
          {t(look.label)}
        </Text>
        <Text variant="bodyStrong" numberOfLines={2}>
          {a.title}
        </Text>
        {a.body ? (
          <Text variant="caption" color="muted" numberOfLines={2}>
            {a.body}
          </Text>
        ) : null}
        <Text variant="micro" color="muted">
          {formatWhen(a.at)}
        </Text>
      </View>
      {unread ? <View style={styles.dot} testID={`alert-unread-${a.id}`} /> : null}
    </Pressable>
  );
}

/** Notifications are off until the member turns them on here (no prompt at start-up). */
function PushCard() {
  const permission = usePushStore((s) => s.permission);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (permission === 'unknown') readPermission().catch(() => undefined);
  }, [permission]);
  if (permission !== 'undetermined' && permission !== 'denied') return null;
  return (
    <Card tone="primary" testID="push-card">
      <View style={styles.pushRow}>
        <Icon name="bell" color="primaryDark" />
        <View style={styles.flex1}>
          <Text variant="bodyStrong">{t('push.title')}</Text>
          <Text variant="caption" color="muted">
            {permission === 'denied' ? t('push.denied') : t('push.body')}
          </Text>
        </View>
      </View>
      {permission === 'undetermined' ? (
        <Button
          label={t('push.turnOn')}
          size="medium"
          loading={busy}
          onPress={() => {
            setBusy(true);
            void requestPushPermission().finally(() => setBusy(false));
          }}
          testID="push-turn-on"
        />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  flex1: { flex: 1, gap: 2 },
  head: { paddingHorizontal: spacing.screen, gap: spacing.md },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  chips: { flexDirection: 'row', gap: spacing.sm },
  list: { paddingHorizontal: spacing.screen, paddingTop: spacing.md, gap: spacing.sm, flexGrow: 1 },
  more: { marginVertical: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.cardLarge, padding: spacing.lg },
  rowUnread: { borderColor: '#C9D6FA', backgroundColor: '#F7F9FF' },
  pressed: { opacity: 0.85 },
  icon: { width: 44, height: 44, borderRadius: radius.chipRect, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary, marginTop: 6 },
  pushRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'center', marginBottom: spacing.md },
});
