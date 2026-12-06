import { useState, type ComponentRef, type Ref } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { colors, fontFamily, maxFontScale, radius, spacing } from '@/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type InputProps = Omit<TextInputProps, 'ref'> & {
  ref?: Ref<ComponentRef<typeof TextInput>>;
  label?: string;
  hint?: string;
  error?: string;
  icon?: IconName;
};

/** Canvas .inp: 54pt high, 1.5px border, radius 16, blue focus ring. */
export function Input({ label, hint, error, icon, onFocus, onBlur, style, ref, ...rest }: InputProps) {
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.danger : focused ? colors.primary : colors.borderStrong;
  return (
    <View style={styles.wrap}>
      {label ? (
        <Text variant="label" color="inkSoft" style={styles.label}>
          {label}
        </Text>
      ) : null}
      <View style={[styles.field, { borderColor }, focused && !error && styles.focusRing]}>
        {icon ? <Icon name={icon} size={20} color="muted" /> : null}
        <TextInput
          ref={ref}
          accessibilityLabel={label ?? rest.placeholder}
          accessibilityHint={error ?? hint}
          placeholderTextColor={colors.mutedLight}
          maxFontSizeMultiplier={maxFontScale}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, style]}
          {...rest}
        />
      </View>
      {error ? (
        <Text variant="micro" color="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" color="muted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  label: { marginBottom: 0 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 54,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderRadius: radius.input,
    paddingHorizontal: spacing.lg,
  },
  focusRing: {
    shadowColor: colors.primary,
    shadowOpacity: 0.14,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 0 },
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 50,
    fontFamily: fontFamily.semibold,
    fontSize: 15,
    color: colors.ink,
    paddingVertical: 0,
  },
});
