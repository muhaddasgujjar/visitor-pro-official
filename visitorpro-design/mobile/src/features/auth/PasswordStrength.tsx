import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { t, type TranslationKey } from '@/i18n';
import { colors, spacing } from '@/theme';

/**
 * 0 to 4: 8 characters is the floor (the server's rule); length 12+, mixed case, a digit and a symbol
 * each add a step. Below 8 characters it is always 0 whatever else is in it.
 */
export function passwordScore(password: string): 0 | 1 | 2 | 3 | 4 {
  if (password.length < 8) return 0;
  let s = 1;
  if (password.length >= 12) s++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) s++;
  if (/\d/.test(password)) s++;
  if (/[^A-Za-z0-9]/.test(password)) s++;
  return Math.min(s, 4) as 1 | 2 | 3 | 4;
}

const LEVELS: { label: TranslationKey; color: string }[] = [
  { label: 'signup.strength.short', color: colors.borderStrong },
  { label: 'signup.strength.weak', color: colors.danger },
  { label: 'signup.strength.fair', color: '#D97706' },
  { label: 'signup.strength.good', color: colors.primary },
  { label: 'signup.strength.strong', color: colors.successAccent },
];

function Bar({ on, color }: { on: boolean; color: string }) {
  const [v] = useState(() => new Animated.Value(on ? 1 : 0));
  useEffect(() => {
    const a = Animated.timing(v, { toValue: on ? 1 : 0, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [on, v]);
  return (
    <View style={styles.track}>
      <Animated.View style={[styles.fill, { backgroundColor: color, transform: [{ scaleX: v }] }]} />
    </View>
  );
}

/** Four bars that fill and change colour as the password gets stronger, with a word for it. */
export function PasswordStrength({ password }: { password: string }) {
  if (!password) return null;
  const score = passwordScore(password);
  const level = LEVELS[score]!;
  return (
    <View style={styles.wrap} accessibilityLabel={t('signup.strength.a11y', { level: t(level.label) })} testID="password-strength">
      <View style={styles.bars}>
        {[1, 2, 3, 4].map((i) => (
          <Bar key={i} on={score >= i} color={level.color} />
        ))}
      </View>
      <Text variant="micro" style={{ color: score === 0 ? colors.muted : level.color }}>
        {t(level.label)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: -spacing.sm },
  bars: { flex: 1, flexDirection: 'row', gap: 6 },
  track: { flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.border, overflow: 'hidden' },
  fill: { ...StyleSheet.absoluteFill, borderRadius: 3, transformOrigin: 'left' },
});
