import { router, usePathname } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Text } from '@/components/ui';
import { t } from '@/i18n';
import { colors, spacing } from '@/theme';

import { useEmergencyStatus } from './queries';

/**
 * While an emergency is on, every screen of every member shows this red bar; it opens the roll call.
 * The bar takes the top safe area, so the screen under it lays out as if it had none.
 */
export function EmergencyFrame({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const status = useEmergencyStatus();
  const path = usePathname();
  const s = status.data;
  const show = !!s?.active && path !== '/emergency';
  // The tree keeps one shape whether the bar shows or not, so the navigator under it never remounts.
  return (
    <View style={styles.flex}>
      {show ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('emergency.bannerLabel', { accounted: s?.accounted ?? 0, total: s?.total ?? 0 })}
        accessibilityLiveRegion="assertive"
        onPress={() => router.push('/emergency')}
        style={[styles.bar, { paddingTop: insets.top + spacing.sm }]}
        testID="emergency-banner"
      >
        <Icon name="siren" size={20} color="white" />
        <View style={styles.flex}>
          <Text variant="label" color="white">
            {t('emergency.bannerTitle')}
          </Text>
          <Text variant="micro" color="white" style={styles.sub}>
            {t('emergency.accounted', { accounted: s?.accounted ?? 0, total: s?.total ?? 0 })}
          </Text>
        </View>
        <Text variant="label" color="white">
          {t('emergency.open')}
        </Text>
        <Icon name="chevronRight" size={18} color="white" />
      </Pressable>
      ) : null}
      <SafeAreaInsetsContext.Provider value={show ? { ...insets, top: 0 } : insets}>
        <View style={styles.flex}>{children}</View>
      </SafeAreaInsetsContext.Provider>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.danger, paddingHorizontal: spacing.screen, paddingBottom: spacing.sm, minHeight: 52 },
  sub: { opacity: 0.9 },
});
