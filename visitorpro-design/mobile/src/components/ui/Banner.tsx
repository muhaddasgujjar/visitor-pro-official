import { StyleSheet, View } from 'react-native';

import { colors, radius, spacing } from '@/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type BannerTone = 'danger' | 'warning' | 'info' | 'success';

const tones: Record<BannerTone, { bg: string; fg: 'danger' | 'warning' | 'primaryDark' | 'success'; icon: IconName }> = {
  danger: { bg: colors.dangerSoft, fg: 'danger', icon: 'warning' },
  warning: { bg: colors.warningSoft, fg: 'warning', icon: 'warning' },
  info: { bg: colors.primarySoft, fg: 'primaryDark', icon: 'lock' },
  success: { bg: colors.successSoft, fg: 'success', icon: 'check' },
};

/** Inline message box (canvas login error: soft red, bold 13). Announced to screen readers. */
export function Banner({ tone = 'danger', text, icon, testID }: { tone?: BannerTone; text: string; icon?: IconName; testID?: string }) {
  const t = tones[tone];
  return (
    <View
      accessibilityRole={tone === 'danger' || tone === 'warning' ? 'alert' : 'text'}
      accessibilityLiveRegion="polite"
      testID={testID}
      style={[styles.banner, { backgroundColor: t.bg }]}
    >
      <Icon name={icon ?? t.icon} size={18} color={t.fg} />
      <Text variant="label" color={t.fg} style={styles.text}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 10, paddingHorizontal: spacing.md, borderRadius: radius.chipRect - 2 },
  text: { flex: 1 },
});
