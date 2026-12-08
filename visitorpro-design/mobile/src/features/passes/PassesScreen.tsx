import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { PassListItem, PassStatus, PassStatusFilter } from '@/api/schema';
import { Button, Chip, EmptyState, ErrorState, Icon, Input, LoadingState, OfflineBanner, Text } from '@/components/ui';
import { t } from '@/i18n';
import { can } from '@/lib/permissions';
import { useRole } from '@/store/session';
import { colors, radius, spacing } from '@/theme';
import { listTuning } from '@/lib/lists';

import { formatWhen } from '../visitors/format';
import { SEARCH_DEBOUNCE_MS } from '../visitors/VisitorsScreen';
import { PASS_FILTERS, passFilterLabel, passTone } from './format';
import { PASSES_PAGE_SIZE, usePassCounts, usePassList } from './queries';

/** Passes tab: every gate pass with its status, searchable by visitor, company or pass number. */
export function PassesScreen() {
  const insets = useSafeAreaInsets();
  const role = useRole();
  const [filter, setFilter] = useState<PassStatusFilter>('active');
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text]);

  const counts = usePassCounts(q);
  const list = usePassList(filter, q);
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([list.refetch(), counts.refetch()]);
    setRefreshing(false);
  };
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const canBook = !!role && can(role, 'visitor.register');

  const empty = () => {
    if (list.isPending) return <LoadingState />;
    if (list.error) return <ErrorState error={list.error} onRetry={() => void list.refetch()} />;
    if (q) return <EmptyState icon="search" title={t('passes.noMatch', { q })} />;
    if (filter === 'active') return <EmptyState icon="ticket" title={t('passes.emptyActive')} body={t('passes.emptyActiveBody')} />;
    return <EmptyState icon="ticket" title={t('passes.noneInFilter', { filter: t(passFilterLabel[filter]) })} />;
  };

  return (
    <View style={[styles.flex, { paddingTop: insets.top + spacing.md }]} testID="passes-screen">
      <View style={styles.head}>
        <View style={styles.titleRow}>
          <Text variant="display" accessibilityRole="header" style={styles.flex1}>
            {t('passes.title')}
          </Text>
          {canBook ? <Button label={t('passes.prebook')} size="medium" variant="soft" icon="clock" onPress={() => router.push('/prebook')} testID="passes-prebook" /> : null}
        </View>
        <Input icon="search" value={text} onChangeText={setText} placeholder={t('passes.search')} accessibilityLabel={t('passes.search')} autoCorrect={false} returnKeyType="search" testID="passes-search" />
        <OfflineBanner />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.chipBar}>
        {PASS_FILTERS.map((f) => (
          <Chip key={f} label={t(passFilterLabel[f])} count={counts.data?.[f]} selected={filter === f} onPress={() => setFilter(f)} />
        ))}
      </ScrollView>
      <FlatList
        {...listTuning}
        data={items}
        keyExtractor={(p) => p.id}
        initialNumToRender={PASSES_PAGE_SIZE}
        renderItem={({ item }) => <PassRow pass={item} onPress={() => router.push({ pathname: '/pass/[id]', params: { id: item.id } })} />}
        contentContainerStyle={[styles.list, { paddingBottom: 120 + insets.bottom }]}
        ListEmptyComponent={empty}
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
        }}
        ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator color={colors.primary} style={styles.more} /> : undefined}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.primary} />}
        testID="passes-list"
      />
    </View>
  );
}

export function PassStatusPill({ status }: { status: PassStatus }) {
  const tone = passTone[status];
  return (
    <View style={[styles.pill, { backgroundColor: colors[tone.bg] }]} testID={`pass-status-${status}`}>
      <Text variant="micro" color={tone.fg}>
        {t(tone.label)}
      </Text>
    </View>
  );
}

function PassRow({ pass, onPress }: { pass: PassListItem; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('passes.rowLabel', { number: pass.number, name: pass.visitorName, status: t(passTone[pass.status].label) })}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      testID={`pass-row-${pass.id}`}
    >
      <View style={styles.ticket}>
        <Icon name="ticket" size={22} color="danger" />
      </View>
      <View style={styles.flex1}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {pass.visitorName}
        </Text>
        <Text variant="caption" color="muted" numberOfLines={1}>
          {[pass.number, pass.company].filter(Boolean).join(' · ')}
        </Text>
      </View>
      <View style={styles.end}>
        <PassStatusPill status={pass.status} />
        <Text variant="micro" color="muted">
          {formatWhen(pass.status === 'active' ? pass.validFrom : pass.validTo)}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  flex1: { flex: 1, gap: 2 },
  head: { paddingHorizontal: spacing.screen, gap: spacing.md },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  chipBar: { flexGrow: 0, flexShrink: 0, marginTop: spacing.md },
  chips: { paddingHorizontal: spacing.screen, gap: spacing.sm },
  list: { paddingHorizontal: spacing.screen, paddingTop: spacing.md, gap: spacing.sm, flexGrow: 1 },
  more: { marginVertical: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.cardLarge, padding: spacing.lg, minHeight: 72 },
  pressed: { opacity: 0.85 },
  ticket: { width: 46, height: 46, borderRadius: radius.chipRect, backgroundColor: colors.dangerSoft, alignItems: 'center', justifyContent: 'center' },
  end: { alignItems: 'flex-end', gap: spacing.xs },
  pill: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-end' },
});
