import { Pressable, StyleSheet, View } from 'react-native';

import { colors, spacing, touchTarget } from '@/theme';

import { Icon } from './Icon';
import { Text } from './Text';

/** Canvas "Keep me signed in": 22pt rounded box, primary border, check when on. */
export function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (next: boolean) => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      onPress={() => onChange(!checked)}
      style={styles.row}
    >
      <View style={[styles.box, checked && styles.on]}>{checked ? <Icon name="check" size={14} color="white" strokeWidth={3} /> : null}</View>
      <Text variant="label" color="inkSoft" style={styles.label}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: touchTarget },
  box: { width: 22, height: 22, borderRadius: 7, borderWidth: 2, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  on: { backgroundColor: colors.primary },
  label: { flexShrink: 1 },
});
