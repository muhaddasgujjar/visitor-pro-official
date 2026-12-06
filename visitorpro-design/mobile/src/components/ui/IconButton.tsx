import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radius, touchTarget } from '@/theme';

import { Icon, type IconName } from './Icon';

type IconButtonProps = {
  icon: IconName;
  label: string;
  onPress?: () => void;
  /** Small red dot, e.g. unread alerts. */
  badge?: boolean;
  bordered?: boolean;
  /** Dark surfaces (the scan screen): translucent white square, white icon. */
  tone?: 'light' | 'dark';
  testID?: string;
};

/** Canvas .ib: 44pt square, radius 14, white with a hairline border. */
export function IconButton({ icon, label, onPress, badge = false, bordered = true, tone = 'light', testID }: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      testID={testID}
      style={({ pressed }) => [styles.button, !bordered && styles.borderless, tone === 'dark' && styles.dark, pressed && styles.pressed]}
    >
      <Icon name={icon} size={22} color={tone === 'dark' ? 'white' : undefined} />
      {badge ? <View style={styles.badge} testID="icon-badge" /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: radius.iconButton,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  borderless: { borderWidth: 0, backgroundColor: 'transparent' },
  dark: { backgroundColor: 'rgba(255,255,255,0.12)', borderColor: 'transparent' },
  pressed: { opacity: 0.7 },
  badge: { position: 'absolute', top: 9, right: 10, width: 10, height: 10, borderRadius: 5, backgroundColor: '#E5484D', borderWidth: 2, borderColor: colors.white },
});
