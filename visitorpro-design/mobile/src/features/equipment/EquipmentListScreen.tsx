import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import type { EquipmentDirection, EquipmentPass, EquipmentTab } from '@/api/schema';
import { Button, Chip, EmptyState, ErrorState, Icon, Input, LoadingState, OfflineBanner, Screen, Text } from '@/components/ui';
import { formatWhen } from '@/features/visitors/format';
import { SEARCH_DEBOUNCE_MS } from '@/features/visitors/VisitorsScreen';
import { t, type TranslationKey } from '@/i18n';
import { can } from '@/lib/permissions';
import { useQueuedEquipment } from '@/offline/queue';
import { SyncBanner, WaitingBadge } from '@/offline/SyncBanner';
import type { EquipmentCreatePayload, QueueItem } from '@/offline/types';
import { useRole, useSessionStore } from '@/store/session';
import { colors, radius, spacing } from '@/theme';

import { EquipmentStatusPill, statusTone } from './components';
import { useEquipmentCounts, useEquipmentList } from './queries';

const TABS: EquipmentTab[] = ['out', 'verified', 'issues'];
const TAB_LABEL: Record<EquipmentTab, TranslationKey> = { out: 'eq.tab.out', verified: 'eq.tab.verified', issues: 'eq.tab.issues' };
const DIRECTIONS: (EquipmentDirection | null)[] = [null, 'in', 'out'];
const DIRECTION_LABEL: Record<'all' | EquipmentDirection, TranslationKey> = { all: 'eq.dir.all', in: 'eq.dir.in', out: 'eq.dir.out' };

const isTab = (v: unknown): v is EquipmentTab => typeof v === 'string' && (TABS as string[]).includes(v);

/**
 * Equipment passes (PRD section 5): tabs Out on site, Verified and Issues with counts, search by plate,
 * driver or pass number, a direction filter, paging, and passes issued offline on top until they sync.
 */
export function EquipmentListScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const role = useRole();
  const orgId = useSessionStore((s) => s.orgId);
  const [tab, setTab] = useState<EquipmentTab>(isTab(params.tab) ? params.tab : 'out');
  const [direction, setDirection] = useState<EquipmentDirection | null>(null);
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text]);

  const counts = useEquipmentCounts(q);
  const list = useEquipmentList(tab, q, direction);
  const queued = useQueuedEquipment(orgId).filter((i) => !q || i.label.toLowerCase().includes(q.toLowerCase()));
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const canCreate = !!role && can(role, 'equipment.create');
  const showQueued = tab === 'out' ? queued : [];

  const empty = () => {
    if (showQueued.length > 0) return null;
    if (list.isPending) return <LoadingState />;
    if (list.error) return <ErrorState error={list.error} onRetry={() => void list.refetch()} />;
    if (q) return <EmptyState icon="search" title={t('eq.noMatch', { q })} />;
    if (tab === 'out' && !direction) return <EmptyState icon="truck" title={t('eq.empty')} />;
    return <EmptyState icon="truck" title={t('eq.emptyTab', { tab: t(TAB_LABEL[tab]) })} />;
  };

  return (
    <Screen
      title={t('eq.listTitle')}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/home'))}
      testID="eq-list-screen"
    >
      <View style={styles.head}>
        {canCreate ? <Button label={t('eq.new')} icon="plus" onPress={() => router.push('/equipment/new')} testID="eq-list-new" /> : null}
        <Input icon="search" value={text} onChangeText={setText} placeholder={t('eq.search')} accessibilityLabel={t('eq.search')} autoCorrect={false} autoCapitalize="characters" returnKeyType="search" testID="eq-search" />
        <OfflineBanner />
        <SyncBanner />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.chipBar}>
        {TABS.map((x) => (
          <Chip key={x} label={t(TAB_LABEL[x])} count={counts.data?.[x]} selected={tab === x} onPress={() => setTab(x)} />
        ))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.chipBar}>
        {DIRECTIONS.map((d) => (
          <Chip key={d ?? 'all'} shape="pill" label={t(DIRECTION_LABEL[d ?? 'all'])} selected={direction === d} onPress={() => setDirection(d)} />
        ))}
      </ScrollView>
      <View style={styles.list} testID="eq-list">
        {showQueued.map((i) => (
          <QueuedRow key={i.id} item={i} />
        ))}
        {items.length === 0 ? empty() : items.map((item) => <PassRow key={item.id} pass={item} onPress={() => router.push({ pathname: '/equipment/[id]', params: { id: item.id } })} />)}
        {list.isFetchingNextPage ? <ActivityIndicator color={colors.primary} style={styles.more} /> : null}
        {list.hasNextPage && !list.isFetchingNextPage ? <Button label={t('common.loadMore')} variant="line" size="medium" onPress={() => void list.fetchNextPage()} testID="eq-load-more" /> : null}
      </View>
    </Screen>
  );
}

function PassRow({ pass, onPress }: { pass: EquipmentPass; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('eq.rowLabel', { number: pass.number, plate: pass.plate, status: t(statusTone[pass.status].label) })}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      testID={`eq-row-${pass.id}`}
    >
      <View style={styles.icon}>
        <Icon name="truck" size={22} color="primaryDark" />
      </View>
      <View style={styles.flex}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {`${pass.plate} · ${pass.number}`}
        </Text>
        <Text variant="caption" color="muted" numberOfLines={1}>
          {t('eq.rowLine', { driver: pass.driverName, count: pass.items.length, time: formatWhen(pass.createdAt) })}
        </Text>
      </View>
      <EquipmentStatusPill status={pass.status} />
    </Pressable>
  );
}

/** A pass issued offline: no number yet; it shows Waiting to sync until the queue sends it. */
function QueuedRow({ item }: { item: QueueItem }) {
  const p = item.payload as EquipmentCreatePayload;
  return (
    <View style={styles.row} testID={`eq-queued-${item.seq}`}>
      <View style={styles.icon}>
        <Icon name="truck" size={22} color="warning" />
      </View>
      <View style={styles.flex}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {t('eq.queuedTitle')}
        </Text>
        <Text variant="caption" color="muted" numberOfLines={1}>
          {t('eq.queuedLine', { plate: p.input.plate, driver: p.input.driverName, count: p.input.items.length })}
        </Text>
      </View>
      <WaitingBadge failed={item.status === 'failed'} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  head: { gap: spacing.md },
  chipBar: { flexGrow: 0 },
  chips: { gap: spacing.sm },
  list: { gap: spacing.sm, flexGrow: 1 },
  more: { marginVertical: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.cardLarge, padding: spacing.lg, minHeight: 72 },
  pressed: { opacity: 0.85 },
  icon: { width: 46, height: 46, borderRadius: radius.chipRect, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
});
