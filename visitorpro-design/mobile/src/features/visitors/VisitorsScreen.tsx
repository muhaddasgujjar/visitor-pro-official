import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { VisitStatusFilter } from '@/api/schema';
import { Chip, EmptyState, ErrorState, Input, LoadingState, OfflineBanner, Text } from '@/components/ui';
import { t } from '@/i18n';
import { SyncBanner } from '@/offline/SyncBanner';
import { useActiveOrg } from '@/store/session';
import { colors, spacing } from '@/theme';
import { listTuning } from '@/lib/lists';

import { VisitorRow } from './components';
import { filterLabel, VISIT_FILTERS } from './format';
import { useVisitCounts, useVisitList, VISITS_PAGE_SIZE } from './queries';

/** Search waits this long after the last key press before asking the server. */
export const SEARCH_DEBOUNCE_MS = 300;

/** Visitors tab: search by name, company or pass number, filter chips with counts, pull to refresh, paging. */
export function VisitorsScreen() {
  const insets = useSafeAreaInsets();
  const org = useActiveOrg();
  const [filter, setFilter] = useState<VisitStatusFilter>('all');
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text]);

  const counts = useVisitCounts(q);
  const list = useVisitList(filter, q);
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([list.refetch(), counts.refetch()]);
    setRefreshing(false);
  };
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];

  const empty = () => {
    if (list.isPending) return <LoadingState />;
    if (list.error) return <ErrorState error={list.error} onRetry={() => void list.refetch()} />;
    if (q) return <EmptyState icon="search" title={t('visitors.noMatch', { q })} body={t('visitors.noMatchBody')} />;
    if (filter !== 'all') return <EmptyState icon="users" title={t('visitors.noneInFilter', { filter: t(filterLabel[filter]) })} />;
    return <EmptyState icon="users" title={t('visitors.empty', { org: org?.name ?? '' })} body={t('visitors.emptyBody')} />;
  };

  return (
    <View style={[styles.flex, { paddingTop: insets.top + spacing.md }]} testID="visitors-screen">
      <View style={styles.head}>
        <Text variant="display" accessibilityRole="header">
          {t('visitors.title')}
        </Text>
        <Input
          icon="search"
          value={text}
          onChangeText={setText}
          placeholder={t('visitors.search')}
          accessibilityLabel={t('visitors.search')}
          autoCorrect={false}
          returnKeyType="search"
          testID="visitors-search"
        />
        <OfflineBanner />
        <SyncBanner />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.chipBar}>
        {VISIT_FILTERS.map((f) => (
          <Chip key={f} label={t(filterLabel[f])} count={counts.data?.[f]} selected={filter === f} onPress={() => setFilter(f)} />
        ))}
      </ScrollView>
      <FlatList
        {...listTuning}
        data={items}
        keyExtractor={(v) => v.id}
        initialNumToRender={VISITS_PAGE_SIZE}
        renderItem={({ item }) => <VisitorRow visit={item} onPress={() => router.push({ pathname: '/visit/[id]', params: { id: item.id } })} />}
        contentContainerStyle={[styles.list, { paddingBottom: 120 + insets.bottom }]}
        ListEmptyComponent={empty}
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
        }}
        ListFooterComponent={
          list.isFetchingNextPage ? <ActivityIndicator color={colors.primary} style={styles.more} testID="visitors-more" /> : undefined
        }
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.primary} />}
        testID="visitors-list"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  head: { paddingHorizontal: spacing.screen, gap: spacing.md },
  chipBar: { flexGrow: 0, flexShrink: 0, marginTop: spacing.md },
  chips: { paddingHorizontal: spacing.screen, gap: spacing.sm },
  list: { paddingHorizontal: spacing.screen, paddingTop: spacing.md, gap: spacing.sm, flexGrow: 1 },
  more: { marginVertical: spacing.lg },
});
