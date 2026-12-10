import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Avatar, Card, EmptyState, Icon, OfflineBanner, Screen, Text } from '@/components/ui';
import { type Scenario } from '@/features/playbooks';
import { useOrgPlaybook } from '@/features/playbooks/useOrgPlaybook';
import { useVisitSummary } from '@/features/visitors/queries';
import { t } from '@/i18n';
import { clock } from '@/lib/clock';
import { useActiveOrg } from '@/store/session';
import { colors, radius, spacing } from '@/theme';

import { liveStatus } from './rules';
import { ScenarioSheet } from './ScenarioSheet';

/** The clock, refreshed every minute, so "Right now" changes while the screen is open. */
function useNow(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => clock.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(clock.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

/**
 * Industry tools (opened from the Home tools card): the organization type's scenarios, its house rules
 * with a live "Right now" row, and the way into equipment passes. All of it comes from the playbook
 * data (rule 5): there is one screen for every type.
 */
export function ToolsScreen() {
  const org = useActiveOrg();
  const playbook = useOrgPlaybook();
  const now = useNow();
  const summary = useVisitSummary();
  const [open, setOpen] = useState<Scenario | null>(null);
  const live = liveStatus(playbook.live, now, summary.data?.onSite ?? null);

  return (
    <Screen title={t('tools.title')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/home'))} testID={`tools-screen-${playbook.type}`}>
      <OfflineBanner message={t('tools.offline')} />
      <Card style={styles.head} testID="tools-head">
        <Avatar name={org?.name ?? playbook.label} size={52} square color={playbook.color} />
        <View style={styles.flex}>
          <Text variant="headline">{org?.name ?? playbook.label}</Text>
          <Text variant="label" color="primaryDark">
            {playbook.label}
          </Text>
          <Text variant="caption" color="muted">
            {playbook.tagline}
          </Text>
        </View>
      </Card>

      {playbook.equipmentPasses ? (
        <Card tone="primary" onPress={() => router.push('/equipment')} accessibilityLabel={t('tools.equipmentTitle')} testID="tools-equipment">
          <View style={styles.row}>
            <View style={styles.icon}>
              <Icon name="truck" size={22} color="primaryDark" />
            </View>
            <View style={styles.flex}>
              <Text variant="bodyStrong">{t('tools.equipmentTitle')}</Text>
              <Text variant="caption" color="muted">
                {t('tools.equipmentBody')}
              </Text>
            </View>
            <Icon name="chevronRight" color="muted" />
          </View>
        </Card>
      ) : null}

      <View style={styles.gap}>
        <Text variant="bodyStrong" accessibilityRole="header">
          {t('tools.scenarios')}
        </Text>
        <Text variant="caption" color="muted">
          {t('tools.scenariosSub')}
        </Text>
      </View>
      {playbook.scenarios.length === 0 ? (
        <EmptyState icon="list" title={t('tools.noScenarios')} />
      ) : (
        playbook.scenarios.map((s) => (
          <Card key={s.id} onPress={() => setOpen(s)} accessibilityLabel={s.name} testID={`scenario-${s.id}`}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <Text variant="bodyStrong">{s.name}</Text>
                <Text variant="caption" color="muted">
                  {s.description}
                </Text>
                {s.equipmentPass ? (
                  <View style={styles.tag}>
                    <Icon name="truck" size={12} color="primaryDark" />
                    <Text variant="micro" color="primaryDark">
                      {t('tools.withLoad')}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Icon name="chevronRight" color="muted" />
            </View>
          </Card>
        ))
      )}

      <Card testID="tools-rules">
        <Text variant="bodyStrong">{t('tools.rules', { type: playbook.label })}</Text>
        {live ? (
          <View style={styles.rule} testID="tools-live">
            <Text variant="bodySmall" color="muted">
              {t('tools.rightNow')}
            </Text>
            {live.open === null ? (
              <Text variant="bodyStrong" color={live.inside >= live.capacity ? 'danger' : 'ink'} testID="tools-live-value">
                {t('tools.insideNow', { count: live.inside, capacity: live.capacity })}
              </Text>
            ) : (
              <Text variant="bodyStrong" color={live.open ? 'success' : 'danger'} testID="tools-live-value">
                {live.text}
              </Text>
            )}
          </View>
        ) : null}
        {playbook.rules.map((r) => (
          <View key={r.label} style={styles.rule}>
            <Text variant="bodySmall" color="muted" style={styles.flex}>
              {r.label}
            </Text>
            <Text variant="bodyStrong" align="right" style={styles.flex}>
              {r.value}
            </Text>
          </View>
        ))}
      </Card>

      <ScenarioSheet playbook={playbook} scenario={open} onClose={() => setOpen(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: 2 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  icon: { width: 44, height: 44, borderRadius: radius.chipRect, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: spacing.xs },
  rule: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md, paddingVertical: spacing.xs },
});
