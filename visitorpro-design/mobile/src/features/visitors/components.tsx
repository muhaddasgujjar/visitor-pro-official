import { Pressable, StyleSheet, View } from 'react-native';

import type { Visit, VisitStatus } from '@/api/schema';
import { Avatar, Text } from '@/components/ui';
import { t } from '@/i18n';
import { colors, radius, spacing } from '@/theme';

import { useQueuedFor } from '@/offline/queue';
import { WaitingBadge } from '@/offline/SyncBanner';

import { rowTime, statusTone } from './format';

export function StatusPill({ status }: { status: VisitStatus }) {
  const tone = statusTone[status];
  return (
    <View style={[styles.pill, { backgroundColor: colors[tone.bg] }]}>
      <Text variant="micro" color={tone.fg}>
        {t(tone.label)}
      </Text>
    </View>
  );
}

/** One visitor in a list: never the ID number (rule 1). */
export function VisitorRow({ visit, onPress }: { visit: Visit; onPress: () => void }) {
  const sub = [visit.visitor.company, visit.purpose].filter(Boolean).join(' · ');
  const queued = useQueuedFor(visit.id);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('visitors.rowLabel', { name: visit.visitor.name, status: t(statusTone[visit.status].label) })}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      testID={`visitor-row-${visit.id}`}
    >
      <Avatar name={visit.visitor.name} size={46} />
      <View style={styles.flex}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {visit.visitor.name}
        </Text>
        <Text variant="caption" color="muted" numberOfLines={1}>
          {sub}
        </Text>
      </View>
      <View style={styles.end}>
        {queued.length > 0 ? (
          <WaitingBadge failed={queued.some((i) => i.status === 'failed')} testID={`visitor-row-sync-${visit.id}`} />
        ) : (
          <StatusPill status={visit.status} />
        )}
        <Text variant="micro" color="muted">
          {rowTime(visit)}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-end' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.cardLarge,
    padding: spacing.lg,
    minHeight: 72,
  },
  pressed: { opacity: 0.85 },
  flex: { flex: 1, gap: 2 },
  end: { alignItems: 'flex-end', gap: spacing.xs },
});
