import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';

import { colors, spacing, touchTarget } from '@/theme';

import { Text } from './Text';

type ToggleProps = {
  value: boolean;
  onValueChange: (next: boolean) => void;
  /** Accessible name. Shown as the row title when a description is given. */
  label: string;
  /** Optional description shown under the label; when present the toggle renders as a settings row. */
  description?: string;
  disabled?: boolean;
};

const TRACK_W = 52;
const TRACK_H = 32;
const KNOB = 26;
const TRAVEL = TRACK_W - KNOB - 6;

/** Canvas settings switch: primary track when on, soft grey when off, white knob. */
export function Toggle({ value, onValueChange, label, description, disabled = false }: ToggleProps) {
  const [anim] = useState(() => new Animated.Value(value ? 1 : 0));

  useEffect(() => {
    Animated.timing(anim, { toValue: value ? 1 : 0, duration: 180, useNativeDriver: false }).start();
  }, [anim, value]);

  const trackColor = anim.interpolate({ inputRange: [0, 1], outputRange: [colors.borderStrong, colors.primary] });
  const translateX = anim.interpolate({ inputRange: [0, 1], outputRange: [0, TRAVEL] });

  const toggle = (
    <Animated.View style={[styles.track, { backgroundColor: trackColor }]}>
      <Animated.View style={[styles.knob, { transform: [{ translateX }] }]} />
    </Animated.View>
  );

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={description}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      style={[styles.row, !description && styles.compact, disabled && styles.disabled]}
      hitSlop={6}
    >
      {description ? (
        <View style={styles.text}>
          <Text variant="label" color="ink">
            {label}
          </Text>
          <Text variant="micro" weight="medium" color="muted">
            {description}
          </Text>
        </View>
      ) : null}
      {toggle}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget, paddingVertical: spacing.sm },
  compact: { alignSelf: 'flex-start' },
  text: { flex: 1, gap: 2 },
  track: { width: TRACK_W, height: TRACK_H, borderRadius: TRACK_H / 2, padding: 3, justifyContent: 'center' },
  knob: {
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    backgroundColor: colors.white,
    shadowColor: colors.ink,
    shadowOpacity: 0.18,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  disabled: { opacity: 0.5 },
});
