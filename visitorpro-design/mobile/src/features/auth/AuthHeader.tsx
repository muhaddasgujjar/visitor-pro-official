import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { Text } from '@/components/ui';
import { t } from '@/i18n';
import { colors, spacing } from '@/theme';

/**
 * The VisitorPro logo on a 64-unit grid: a rounded tile, a shield whose top is a gate arch, and a
 * check through it (a visitor let in safely). The same paths make the app icon
 * (scripts/make-icons.mjs), so change both together.
 */
export const LOGO_PATHS = {
  shield: 'M32 10c6.2 4.6 13 6.8 20 7.2v13.3c0 11.6-8 20.4-20 24.5-12-4.1-20-12.9-20-24.5V17.2c7-.4 13.8-2.6 20-7.2z',
  arch: 'M21 34v-6a11 11 0 0 1 22 0v6',
  check: 'M24.5 37.5l5.5 5.5 10-11',
} as const;

const DEEP = '#1238B5';
const MINT = '#5EE6A8';

/** The tile alone. On the dark brand screens the tile turns white and the shield blue. */
export function LogoMark({ size = 56, light = false }: { size?: number; light?: boolean }) {
  const shieldFill = light ? 'url(#vpBlue)' : '#FFFFFF';
  const line = light ? '#FFFFFF' : colors.primary;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 64 64">
        <Defs>
          <LinearGradient id="vpTile" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={light ? '#FFFFFF' : '#3B6BFF'} />
            <Stop offset="1" stopColor={light ? '#E6EDFF' : DEEP} />
          </LinearGradient>
          <LinearGradient id="vpBlue" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#3B6BFF" />
            <Stop offset="1" stopColor={DEEP} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="64" height="64" rx="18" fill="url(#vpTile)" />
        <Path d={LOGO_PATHS.shield} fill={shieldFill} />
        <Path d={LOGO_PATHS.arch} fill="none" stroke={line} strokeOpacity={0.35} strokeWidth={3} strokeLinecap="round" />
        <Path d={LOGO_PATHS.check} fill="none" stroke={light ? MINT : line} strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}

/** Logo and app name, as on the splash, welcome and auth screens. */
export function BrandMark({ size = 56, light = false }: { size?: number; light?: boolean }) {
  return (
    <View style={styles.row}>
      <LogoMark size={size} light={light} />
      <Text variant="title" color={light ? 'white' : 'ink'} style={size >= 60 ? styles.big : undefined}>
        {t('common.appName')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  big: { fontSize: 28, lineHeight: 34, letterSpacing: -0.6 },
});
