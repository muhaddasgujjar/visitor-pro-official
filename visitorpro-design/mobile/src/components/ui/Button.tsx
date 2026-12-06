import { ActivityIndicator, Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radius, shadows, touchTarget } from '@/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type ButtonVariant = 'primary' | 'soft' | 'line' | 'danger';
export type ButtonSize = 'large' | 'medium';

export type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  label: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  loading?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
};

const variantStyles: Record<ButtonVariant, { bg: string; fg: 'white' | 'primaryDark' | 'ink'; border?: string; shadow?: ViewStyle }> = {
  primary: { bg: colors.primary, fg: 'white', shadow: shadows.primary },
  soft: { bg: colors.primarySoft, fg: 'primaryDark' },
  line: { bg: colors.surface, fg: 'ink', border: colors.borderStrong },
  danger: { bg: colors.danger, fg: 'white', shadow: shadows.danger },
};

/** Canvas .btn: 54pt high, radius 18, bold 16. Medium size is 46pt (still above the 44pt target). */
export function Button({
  label,
  variant = 'primary',
  size = 'large',
  icon,
  loading = false,
  disabled,
  fullWidth = true,
  style,
  ...rest
}: ButtonProps) {
  const v = variantStyles[variant];
  const isDisabled = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!isDisabled, busy: loading }}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: size === 'large' ? 54 : 46,
          backgroundColor: v.bg,
          borderWidth: v.border ? 1.5 : 0,
          borderColor: v.border,
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
        },
        !isDisabled && v.shadow,
        isDisabled && styles.disabled,
        pressed && styles.pressed,
        style,
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator color={v.fg === 'white' ? colors.white : colors.primary} />
      ) : (
        <View style={styles.content}>
          {icon ? <Icon name={icon} size={20} color={v.fg} /> : null}
          <Text variant="button" color={v.fg} numberOfLines={1}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minWidth: touchTarget,
    borderRadius: radius.buttonLarge,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pressed: { transform: [{ scale: 0.97 }] },
  disabled: { opacity: 0.5 },
});
