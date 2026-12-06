import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radius, spacing } from '@/theme';

export type CardTone = 'default' | 'primary' | 'warning' | 'danger' | 'success';

type CardProps = {
  children: ReactNode;
  tone?: CardTone;
  padded?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

const tones: Record<CardTone, { bg: string; border: string }> = {
  default: { bg: colors.surface, border: colors.border },
  primary: { bg: '#F2F5FF', border: '#C9D6FA' },
  warning: { bg: '#FFF8EA', border: '#F5DDA8' },
  danger: { bg: colors.dangerSoft, border: '#F6C9C4' },
  success: { bg: colors.successSoft, border: '#B7E6D1' },
};

/** Canvas .card: white, 1px border, radius 22. Tinted tones match the tools and requests cards. */
export function Card({ children, tone = 'default', padded = true, onPress, accessibilityLabel, style, testID }: CardProps) {
  const t = tones[tone];
  const cardStyle = [styles.card, { backgroundColor: t.bg, borderColor: t.border }, padded && styles.padded, style];
  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        testID={testID}
        style={({ pressed }) => [cardStyle, pressed && styles.pressed]}
      >
        {children}
      </Pressable>
    );
  }
  return (
    <View style={cardStyle} testID={testID}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.cardLarge },
  padded: { padding: spacing.xl },
  pressed: { opacity: 0.85 },
});
