import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OfflineBanner, Text } from '@/components/ui';
import { t } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { colors, radius, spacing, touchTarget } from '@/theme';

import { Aurora, NAVY } from './Aurora';
import { BrandMark } from './AuthHeader';
import { GlassBack } from './AuthButtons';
import { FadeUp } from './FadeUp';

type Mode = 'login' | 'signup';

type Props = {
  mode: Mode;
  title: string;
  subtitle: string;
  onBack?: () => void;
  offlineMessage?: string;
  /** Under the subtitle on the dark header (the sign-up steps). */
  badge?: ReactNode;
  /** Changes each time the form is refused: the panel shakes and the phone buzzes once. */
  shakeKey?: number;
  children: ReactNode;
  /** Under the form: the main button and the other ways in. */
  footer: ReactNode;
  testID?: string;
};

/**
 * Login and Register: the brand's night-blue header with drifting light, then a white panel that
 * rises over it holding a Sign in / Create account switch, the form and the actions, in one scroll
 * that keeps clear of the keyboard.
 *
 * The panel's opacity and transform are always present in its style (only their values change):
 * adding or removing them on a view that holds text fields re-parents the fields on iOS and drops the
 * keyboard (see Input).
 */
export function AuthLayout({ mode, title, subtitle, onBack, offlineMessage, badge, shakeKey = 0, children, footer, testID }: Props) {
  const insets = useSafeAreaInsets();
  const [rise] = useState(() => new Animated.Value(0));
  const [shake] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const a = Animated.spring(rise, { toValue: 1, damping: 20, stiffness: 160, mass: 1, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [rise]);

  useEffect(() => {
    if (!shakeKey) return;
    haptic.error();
    shake.setValue(0);
    const step = (to: number) => Animated.timing(shake, { toValue: to, duration: 55, easing: Easing.linear, useNativeDriver: true });
    const a = Animated.sequence([step(1), step(-1), step(0.7), step(-0.7), step(0.3), step(0)]);
    a.start();
    return () => a.stop();
  }, [shakeKey, shake]);

  return (
    <View style={styles.flex} testID={testID}>
      <StatusBar style="light" />
      <Aurora />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll} bounces={false} showsVerticalScrollIndicator={false}>
          <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
            <View style={styles.topRow}>
              {onBack ? <GlassBack onPress={onBack} /> : <View style={styles.backSpace} />}
              <BrandMark size={30} light />
              <View style={styles.backSpace} />
            </View>
            <FadeUp delay={80} style={styles.heading}>
              <Text variant="display" color="white" style={styles.title} accessibilityRole="header">
                {title}
              </Text>
              <Text variant="body" weight="medium" style={styles.subtitle}>
                {subtitle}
              </Text>
              {badge}
            </FadeUp>
          </View>

          <Animated.View
            style={[
              styles.panel,
              { paddingBottom: insets.bottom + spacing.xl },
              {
                opacity: rise,
                transform: [
                  { translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [60, 0] }) },
                  { translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-10, 10] }) },
                ],
              },
            ]}
          >
            <ModeSwitch mode={mode} />
            <OfflineBanner message={offlineMessage} />
            {children}
            <View style={styles.footer}>{footer}</View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

/** The two-way switch at the top of the panel. The pill slides, then the other screen opens. */
function ModeSwitch({ mode }: { mode: Mode }) {
  const [width, setWidth] = useState(0);
  const [pos] = useState(() => new Animated.Value(mode === 'login' ? 0 : 1));
  const go = (to: Mode) => {
    if (to === mode) return;
    haptic.select();
    Animated.spring(pos, { toValue: to === 'login' ? 0 : 1, damping: 18, stiffness: 220, useNativeDriver: true }).start();
    setTimeout(() => router.replace(to === 'login' ? '/login' : '/signup'), 140);
  };
  const half = Math.max(0, (width - 8) / 2);
  const tabs: { key: Mode; label: string; testID: string }[] = [
    { key: 'login', label: t('auth.tabSignIn'), testID: mode === 'signup' ? 'signup-to-login' : 'auth-tab-login' },
    { key: 'signup', label: t('auth.tabRegister'), testID: mode === 'login' ? 'login-to-signup' : 'auth-tab-signup' },
  ];
  return (
    <View style={styles.switch} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} accessibilityRole="tablist">
      {width > 0 ? (
        <Animated.View style={[styles.pill, { width: half, transform: [{ translateX: pos.interpolate({ inputRange: [0, 1], outputRange: [0, half] }) }] }]} />
      ) : null}
      {tabs.map((tab) => {
        const on = tab.key === mode;
        return (
          <Pressable
            key={tab.key}
            onPress={() => go(tab.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={tab.label}
            style={styles.tab}
            testID={tab.testID}
          >
            <Text variant="bodyStrong" color={on ? 'ink' : 'muted'}>
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: NAVY },
  scroll: { flexGrow: 1 },
  header: { paddingHorizontal: spacing.screen, paddingBottom: spacing.xxl + spacing.md, gap: spacing.lg },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backSpace: { width: touchTarget, height: touchTarget },
  heading: { gap: spacing.xs },
  title: { fontSize: 32, lineHeight: 38, letterSpacing: -0.8 },
  subtitle: { color: 'rgba(255,255,255,0.75)' },
  panel: {
    flexGrow: 1,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    marginTop: -spacing.xl,
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.xl,
    gap: spacing.lg,
  },
  footer: { gap: spacing.md, marginTop: spacing.xs },
  switch: { flexDirection: 'row', padding: 4, borderRadius: radius.input + 2, backgroundColor: colors.surfaceTint, borderWidth: 1, borderColor: colors.border },
  pill: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: radius.input - 2,
    backgroundColor: colors.surface,
    shadowColor: '#0F1B3D',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  tab: { flex: 1, minHeight: touchTarget, alignItems: 'center', justifyContent: 'center' },
});
