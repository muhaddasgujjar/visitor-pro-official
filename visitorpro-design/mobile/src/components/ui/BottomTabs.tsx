import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CenterAction, TabConfig, TabItem } from '@/features/navigation/tabs';
import { t } from '@/i18n';
import { colors, compactFontScale, radius, shadows } from '@/theme';

import { Icon } from './Icon';
import { Text } from './Text';

type BottomTabsProps = {
  config: TabConfig;
  activeKey: string;
  onTabPress: (key: string) => void;
  /** Count badges per tab key (unread alerts). Zero or missing shows none. */
  badges?: Partial<Record<string, number>>;
  onCenterPress: (key: string) => void;
  /** Render in normal flow (gallery) instead of pinned to the bottom of the screen. */
  inline?: boolean;
};

function TabButton({ item, active, onPress, badge = 0 }: { item: TabItem; active: boolean; onPress: () => void; badge?: number }) {
  // Milestone 8: inactive labels use `muted` (6.1:1 on white); the canvas mutedLight is 4.48:1, under WCAG AA.
  const color = active ? 'primary' : 'muted';
  const label = badge > 0 ? t('tabs.withBadge', { label: t(item.label), count: badge }) : t(item.label);
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.tab}
    >
      <View>
        <Icon name={item.icon} size={24} color={color} />
        {badge > 0 ? (
          <View style={styles.badge} testID={`tab-badge-${item.key}`}>
            <Text variant="tab" color="white" style={styles.badgeText} maxFontSizeMultiplier={compactFontScale}>
              {badge > 99 ? '99+' : badge}
            </Text>
          </View>
        ) : null}
      </View>
      <Text variant="tab" color={color} numberOfLines={1} maxFontSizeMultiplier={compactFontScale}>
        {t(item.label)}
      </Text>
    </Pressable>
  );
}

/** Raised centre button with the canvas pulse ring (disabled when the user prefers reduced motion). */
function CenterButton({ action, onPress }: { action: CenterAction; onPress: () => void }) {
  const [pulse] = useState(() => new Animated.Value(0));

  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduce) => {
        if (reduce || cancelled) return;
        loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 2000, useNativeDriver: true }));
        loop.start();
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      loop?.stop();
    };
  }, [pulse]);

  const ringScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.5] });
  const ringOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] });

  return (
    <View style={styles.centerSlot}>
      <Animated.View pointerEvents="none" style={[styles.ring, { opacity: ringOpacity, transform: [{ scale: ringScale }] }]} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t(action.label)}
        onPress={onPress}
        style={({ pressed }) => [styles.fab, pressed && styles.fabPressed]}
        testID="tab-center"
      >
        <Icon name={action.icon} size={28} color="white" />
      </Pressable>
    </View>
  );
}

/** Canvas .nav: 88pt bar, translucent white, top border, four tabs and a raised 62pt centre action. */
export function BottomTabs({ config, activeKey, onTabPress, onCenterPress, badges, inline = false }: BottomTabsProps) {
  const insets = useSafeAreaInsets();
  const bottomPad = inline ? 12 : Math.max(insets.bottom, 12);
  return (
    <View accessibilityRole="tablist" style={[styles.bar, { paddingBottom: bottomPad }, !inline && styles.pinned]}>
      {config.left.map((item) => (
        <TabButton key={item.key} item={item} badge={badges?.[item.key]} active={item.key === activeKey} onPress={() => onTabPress(item.key)} />
      ))}
      <CenterButton action={config.center} onPress={() => onCenterPress(config.center.key)} />
      {config.right.map((item) => (
        <TabButton key={item.key} item={item} badge={badges?.[item.key]} active={item.key === activeKey} onPress={() => onTabPress(item.key)} />
      ))}
    </View>
  );
}

const FAB = 62;

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-around',
    paddingTop: 8,
    paddingHorizontal: 8,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  pinned: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  badge: { position: 'absolute', top: -6, left: 14, minWidth: 18, minHeight: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: '#E5484D', borderWidth: 2, borderColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: 10, lineHeight: 12 },
  tab: { width: 62, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 3, borderRadius: 14 },
  centerSlot: { width: FAB, height: 56, alignItems: 'center' },
  ring: { position: 'absolute', top: -22, width: FAB, height: FAB, borderRadius: radius.fab, backgroundColor: colors.primary },
  fab: {
    position: 'absolute',
    top: -22,
    width: FAB,
    height: FAB,
    borderRadius: radius.fab,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.fab,
  },
  fabPressed: { transform: [{ scale: 0.95 }] },
});
