import { useState, type ComponentRef, type Ref } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { t } from '@/i18n';
import { colors, fontFamily, maxFontScale, radius, spacing } from '@/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type InputProps = Omit<TextInputProps, 'ref'> & {
  ref?: Ref<ComponentRef<typeof TextInput>>;
  label?: string;
  hint?: string;
  error?: string;
  icon?: IconName;
  /** Shows a green check at the end of the field (a value that passed its rules). */
  valid?: boolean;
};

/** Canvas .inp: 54pt high, 1.5px border, radius 16, blue focus ring. A password field gets an eye to show it. */
export function Input({ label, hint, error, icon, valid = false, onFocus, onBlur, style, ref, secureTextEntry, ...rest }: InputProps) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  const borderColor = error ? colors.danger : focused ? colors.primary : colors.borderStrong;
  return (
    <View style={styles.wrap}>
      {label ? (
        <Text variant="label" color="inkSoft" style={styles.label}>
          {label}
        </Text>
      ) : null}
      {/*
        The ring changes only shadowOpacity. A shadowColor present on focus but absent otherwise made this
        view switch between "stacking context" and not (ViewShadowNode.cpp), so iOS re-parented the native
        text field on focus and whenever an error appeared, which dropped the keyboard after one character.
        collapsable={false} keeps the view's native structure fixed whatever its style.
      */}
      <View collapsable={false} style={[styles.field, { borderColor }, styles.ring, focused && !error && styles.ringOn]}>
        {icon ? <Icon name={icon} size={20} color="muted" /> : null}
        <TextInput
          ref={ref}
          accessibilityLabel={label ?? rest.placeholder}
          accessibilityHint={error ?? hint}
          placeholderTextColor={colors.muted}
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
          secureTextEntry={secureTextEntry ? hidden : false}
          {...rest}
        />
        {valid && !error ? (
          <View style={styles.valid} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Icon name="check" size={13} color="white" strokeWidth={3} />
          </View>
        ) : null}
        {secureTextEntry ? (
          <Pressable
            onPress={() => setHidden((h) => !h)}
            accessibilityRole="button"
            accessibilityLabel={hidden ? t('login.showPassword') : t('login.hidePassword')}
            hitSlop={6}
            style={styles.eye}
          >
            <Icon name={hidden ? 'eye' : 'eyeOff'} size={20} color="muted" />
          </Pressable>
        ) : null}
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
  ring: {
    shadowColor: colors.primary,
    shadowOpacity: 0,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 0 },
  },
  ringOn: { shadowOpacity: 0.14 },
  valid: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.successAccent, alignItems: 'center', justifyContent: 'center' },
  eye: { width: 40, height: 44, marginRight: -spacing.sm, alignItems: 'center', justifyContent: 'center' },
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
