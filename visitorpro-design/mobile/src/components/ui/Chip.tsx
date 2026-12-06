import { Pressable, StyleSheet } from 'react-native';

import { colors, radius, touchTarget } from '@/theme';

import { Text } from './Text';

type ChipProps = {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  /** Optional count shown after the label, as in "On site · 3". */
  count?: number;
  /** 'rect' is the canvas filter chip (radius 14); 'pill' uses the token chip radius. */
  shape?: 'rect' | 'pill';
};

/** Canvas .chip: 44pt high, 1.5px border, bold 14; selected is solid primary. */
export function Chip({ label, selected = false, onPress, count, shape = 'rect' }: ChipProps) {
  const text = count === undefined ? label : `${label} · ${count}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={text}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        { borderRadius: shape === 'pill' ? radius.chip : radius.chipRect },
        selected ? styles.on : styles.off,
        pressed && styles.pressed,
      ]}
    >
      <Text variant="bodySmall" weight="bold" color={selected ? 'white' : 'chipInk'} numberOfLines={1}>
        {text}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: touchTarget,
    paddingHorizontal: 16,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  on: { backgroundColor: colors.primary, borderColor: colors.primary },
  off: { backgroundColor: colors.surface, borderColor: colors.borderStrong },
  pressed: { opacity: 0.8 },
});
