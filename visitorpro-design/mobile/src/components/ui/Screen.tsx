import { useRef, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { colors, spacing } from '@/theme';

import { IconButton } from './IconButton';
import { OfflineBanner } from './states';
import { Text } from './Text';

type ScreenProps = {
  children: ReactNode;
  /** Centred bold title with a back button, as on the canvas detail screens. */
  title?: string;
  onBack?: () => void;
  headerRight?: ReactNode;
  /** Pinned under the scroll area (main button of a form). */
  footer?: ReactNode;
  /** Extra bottom space when a tab bar overlays the screen. */
  tabBarInset?: boolean;
  background?: string;
  scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null>;
  contentStyle?: StyleProp<ViewStyle>;
  offlineMessage?: string;
  testID?: string;
};

/** Every screen: safe areas, keyboard handling, scrolling, an optional header and the offline strip. */
export function Screen({ children, title, onBack, headerRight, footer, tabBarInset = false, background = colors.bg, scrollRef, contentStyle, offlineMessage, testID }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const ownRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const hasHeader = !!title || !!onBack || !!headerRight;
  return (
    <KeyboardAvoidingView style={[styles.flex, { backgroundColor: background }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined} testID={testID}>
      <ScrollView
        ref={scrollRef ?? ownRef}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + spacing.md, paddingBottom: (tabBarInset ? 120 : spacing.xxl) + (footer ? 0 : insets.bottom) },
          contentStyle,
        ]}
      >
        {hasHeader ? (
          <View style={styles.header}>
            {onBack ? <IconButton icon="back" label={t('common.back')} onPress={onBack} /> : <View style={styles.side} />}
            <Text variant="headline" align="center" accessibilityRole="header" style={styles.title} numberOfLines={1}>
              {title ?? ''}
            </Text>
            {headerRight ?? <View style={styles.side} />}
          </View>
        ) : null}
        <OfflineBanner message={offlineMessage} />
        {children}
      </ScrollView>
      {footer ? <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: spacing.screen, gap: spacing.lg, flexGrow: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 },
  side: { width: 44 },
  title: { flex: 1 },
  footer: { paddingHorizontal: spacing.screen, paddingTop: spacing.md, gap: spacing.sm, backgroundColor: 'transparent' },
});
