import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Icon, Sheet, Text } from '@/components/ui';
import { t } from '@/i18n';
import { colors, radius, spacing } from '@/theme';

import { formatTime } from '@/features/visitors/format';

import { discardItem, kindLabel, retryItem, useMyQueue, useQueueStore } from './queue';

/** Small "Waiting to sync" pill for a visitor with a queued action. */
export function WaitingBadge({ failed = false, testID }: { failed?: boolean; testID?: string }) {
  return (
    <View style={[styles.badge, failed && styles.badgeFailed]} testID={testID}>
      <Icon name={failed ? 'warning' : 'refresh'} size={12} color={failed ? 'danger' : 'warning'} />
      <Text variant="micro" color={failed ? 'danger' : 'warning'}>
        {failed ? t('sync.failedBadge') : t('sync.waiting')}
      </Text>
    </View>
  );
}

/**
 * Global strip with the number of queued items; tap for the list, where failed items show the
 * server's reason with Retry and Discard.
 */
export function SyncBanner() {
  const items = useMyQueue();
  const syncing = useQueueStore((s) => s.syncing);
  const [open, setOpen] = useState(false);
  if (items.length === 0) return null;
  const failed = items.filter((i) => i.status === 'failed').length;
  const pending = items.length - failed;
  const parts = [pending > 0 ? t('sync.pendingCount', { count: pending }) : null, failed > 0 ? t('sync.failedCount', { count: failed }) : null].filter(Boolean);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityHint={t('sync.openList')}
        onPress={() => setOpen(true)}
        style={[styles.banner, failed > 0 && styles.bannerFailed]}
        testID="sync-banner"
      >
        <Icon name={failed > 0 ? 'warning' : 'refresh'} size={16} color={failed > 0 ? 'danger' : 'warning'} />
        <Text variant="micro" color={failed > 0 ? 'danger' : 'warning'} style={styles.flex}>
          {parts.join(' · ')}
          {syncing ? ` · ${t('sync.syncing')}` : ''}
        </Text>
        <Icon name="chevronRight" size={16} color={failed > 0 ? 'danger' : 'warning'} />
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title={t('sync.title')}>
        <View style={styles.list} testID="sync-list">
          {items.map((item) => (
            <View key={item.id} style={styles.item} testID={`sync-item-${item.seq}`}>
              <View style={styles.row}>
                <View style={styles.flex}>
                  <Text variant="bodyStrong">{item.label}</Text>
                  <Text variant="caption" color="muted">
                    {t('sync.itemLine', { action: t(kindLabel[item.kind]), time: formatTime(item.localAt) })}
                  </Text>
                </View>
                <WaitingBadge failed={item.status === 'failed'} />
              </View>
              {item.status === 'failed' ? (
                <>
                  <Text variant="caption" color="danger" testID={`sync-reason-${item.seq}`}>
                    {item.errorMessage}
                  </Text>
                  <View style={styles.row}>
                    <Button label={t('common.retry')} size="medium" variant="soft" icon="refresh" style={styles.flex} onPress={() => void retryItem(item.id)} testID={`sync-retry-${item.seq}`} />
                    <Button label={t('sync.discard')} size="medium" variant="line" style={styles.flex} onPress={() => void discardItem(item.id)} testID={`sync-discard-${item.seq}`} />
                  </View>
                </>
              ) : null}
            </View>
          ))}
        </View>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.warningSoft,
    borderRadius: radius.chipRect - 2,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 44,
  },
  bannerFailed: { backgroundColor: colors.dangerSoft },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.warningSoft, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' },
  badgeFailed: { backgroundColor: colors.dangerSoft },
  list: { gap: spacing.md },
  item: { gap: spacing.sm, paddingBottom: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
