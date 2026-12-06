import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar, Button, Icon, Sheet, Text, useToast } from '@/components/ui';
import { switchOrg } from '@/features/auth/session';
import { getPlaybook } from '@/features/playbooks';
import { t } from '@/i18n';
import { useSessionStore } from '@/store/session';
import { colors, radius, spacing, touchTarget } from '@/theme';

/** Canvas "Your organizations" sheet: every membership with its role, the active one ticked. */
export function OrgSwitcherSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const orgs = useSessionStore((s) => s.orgs);
  const activeId = useSessionStore((s) => s.orgId);
  const toast = useToast();

  const pick = async (orgId: string, name: string) => {
    onClose();
    if (orgId === activeId) return;
    await switchOrg(orgId);
    toast.show(t('switcher.switched', { org: name }), 'success');
  };
  const go = (path: '/org-new' | '/join') => {
    onClose();
    router.push(path);
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={t('switcher.title')}>
      <Text variant="label" color="muted">
        {t('switcher.body')}
      </Text>
      <View style={styles.list} accessibilityRole="radiogroup">
        {orgs.length === 0 ? (
          <Text variant="bodySmall" color="muted">
            {t('switcher.empty')}
          </Text>
        ) : null}
        {orgs.map((o) => {
          const active = o.id === activeId;
          return (
            <Pressable
              key={o.id}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${o.name}, ${t(`roles.${o.role}`)}`}
              onPress={() => void pick(o.id, o.name)}
              style={[styles.row, active && styles.rowActive]}
              testID={`switcher-org-${o.id}`}
            >
              <Avatar name={o.name} size={42} square color={getPlaybook(o.type).color} />
              <View style={styles.flex}>
                <Text variant="bodyStrong">{o.name}</Text>
                <Text variant="caption" color="muted">
                  {t(`roles.${o.role}`)} · {getPlaybook(o.type).label}
                </Text>
              </View>
              {active ? <Icon name="check" color="primary" strokeWidth={3} /> : null}
            </Pressable>
          );
        })}
      </View>
      <View style={styles.actions}>
        <Button label={t('switcher.create')} icon="plus" variant="soft" onPress={() => go('/org-new')} testID="switcher-create" />
        <Button label={t('switcher.join')} icon="key" variant="line" onPress={() => go('/join')} testID="switcher-join" />
      </View>
    </Sheet>
  );
}

/** Header chip from the canvas: org badge, name and a down chevron; opens the switcher. */
export function OrgChip({ onPress }: { onPress: () => void }) {
  const org = useSessionStore((s) => s.orgs.find((o) => o.id === s.orgId) ?? null);
  if (!org) return null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('switcher.open')} accessibilityHint={org.name} onPress={onPress} style={styles.chip} testID="org-chip">
      <Avatar name={org.name} size={34} square color={getPlaybook(org.type).color} />
      <Text variant="bodySmall" weight="extrabold" numberOfLines={1} style={styles.chipName}>
        {org.name}
      </Text>
      <Icon name="chevronDown" size={16} color="muted" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.input, borderWidth: 1.5, borderColor: colors.border, minHeight: touchTarget + 16 },
  rowActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  flex: { flex: 1 },
  actions: { gap: spacing.sm },
  chip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: touchTarget,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: 16,
    paddingVertical: 4,
    paddingLeft: 5,
    paddingRight: 12,
    maxWidth: '80%',
  },
  chipName: { flexShrink: 1 },
});
