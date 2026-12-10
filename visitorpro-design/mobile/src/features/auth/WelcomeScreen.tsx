import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { friendlyMessage } from '@/api';
import { Banner, Icon, Text } from '@/components/ui';
import { t } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useReducedMotion } from '@/lib/motion';
import { radius, spacing } from '@/theme';

import { NAVY } from './Aurora';
import { BrandMark } from './AuthHeader';
import { GoogleButton } from './AuthButtons';
import { FadeUp } from './FadeUp';
import { LogoReveal, REVEAL_MS } from './LogoReveal';
import { useGoogleSignIn } from './useGoogleSignIn';

const PHOTO = require('../../../assets/photos/welcome-entrance.jpg') as number;

/** The intro plays once per launch, not each time the user comes back to Welcome. */
let introPlayed = false;

/**
 * First screen: a building entrance at dusk filling the screen under a deep-blue fade, the promise in
 * large type, and the ways in at the bottom (Sign in on glass, Google, Create an account). On a cold
 * start the logo reveal plays over it first.
 */
export function WelcomeScreen() {
  const insets = useSafeAreaInsets();
  const google = useGoogleSignIn();
  const still = useReducedMotion();
  const [intro] = useState(() => !introPlayed);
  const [introDone, setIntroDone] = useState(!intro);
  const lead = intro && !still ? REVEAL_MS + 150 : 0;
  const go = (href: '/signup' | '/login') => {
    haptic.tap();
    router.push(href);
  };

  // Slow push-in on the photo (Ken Burns), still when motion is reduced.
  const [zoom] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (still) return;
    const ease = Easing.inOut(Easing.sin);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(zoom, { toValue: 1, duration: 16000, easing: ease, useNativeDriver: true }),
        Animated.timing(zoom, { toValue: 0, duration: 16000, easing: ease, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [zoom, still]);

  const finishIntro = () => {
    introPlayed = true;
    setIntroDone(true);
  };

  return (
    <View style={styles.root} testID="welcome-screen">
      <StatusBar style="light" />
      <Animated.Image
        source={PHOTO}
        resizeMode="cover"
        accessibilityIgnoresInvertColors
        style={[styles.photo, { transform: [{ scale: zoom.interpolate({ inputRange: [0, 1], outputRange: [1.04, 1.14] }) }] }]}
      />
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="welcomeFade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={NAVY} stopOpacity={0.55} />
            <Stop offset="0.28" stopColor={NAVY} stopOpacity={0.12} />
            <Stop offset="0.55" stopColor={NAVY} stopOpacity={0.45} />
            <Stop offset="0.78" stopColor={NAVY} stopOpacity={0.88} />
            <Stop offset="1" stopColor={NAVY} stopOpacity={0.97} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="#1238B5" opacity={0.18} />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#welcomeFade)" />
      </Svg>

      <View style={[styles.content, { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.lg }]}>
        <FadeUp delay={lead}>
          <BrandMark size={36} light />
        </FadeUp>

        <View style={styles.spacer} />

        <FadeUp delay={lead + 120} style={styles.copy}>
          <Text variant="display" color="white" style={styles.title} accessibilityRole="header">
            {t('welcome.headline')}
          </Text>
          <Text variant="body" weight="medium" style={styles.body}>
            {t('welcome.body')}
          </Text>
          <View style={styles.trust}>
            <Icon name="shield" size={15} color="successBright" />
            <Text variant="caption" style={styles.trustText}>
              {t('welcome.trust')}
            </Text>
          </View>
        </FadeUp>

        {google.error ? <Banner tone="danger" text={friendlyMessage(google.error)} testID="welcome-google-error" /> : null}

        <FadeUp delay={lead + 260} style={styles.actions}>
          <Pressable
            onPress={() => go('/login')}
            accessibilityRole="button"
            accessibilityLabel={t('welcome.signIn')}
            style={({ pressed }) => [styles.glass, pressed && styles.pressedIn]}
            testID="welcome-login"
          >
            <Text variant="button" color="white">
              {t('welcome.signIn')}
            </Text>
          </Pressable>
          <GoogleButton label={t('google.continue')} onPress={() => google.mutate()} loading={google.isPending} testID="welcome-google" />
          <Pressable onPress={() => go('/signup')} accessibilityRole="button" accessibilityLabel={t('welcome.getStarted')} hitSlop={8} style={styles.link} testID="welcome-start">
            <Text variant="bodySmall" style={styles.linkLead}>
              {t('welcome.newHere')}{' '}
            </Text>
            <Text variant="bodyStrong" color="white" style={styles.linkText}>
              {t('welcome.getStarted')}
            </Text>
          </Pressable>
        </FadeUp>
      </View>

      {introDone ? null : <LogoReveal still={still} onDone={finishIntro} />}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: NAVY, overflow: 'hidden' },
  photo: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
  content: { flex: 1, paddingHorizontal: spacing.screen, gap: spacing.lg },
  spacer: { flex: 1 },
  copy: { gap: spacing.sm },
  title: { fontSize: 42, lineHeight: 48, letterSpacing: -1.2 },
  body: { color: 'rgba(255,255,255,0.8)' },
  trust: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs },
  trustText: { color: 'rgba(255,255,255,0.72)', flexShrink: 1 },
  actions: { gap: spacing.md, marginTop: spacing.sm },
  glass: {
    minHeight: 56,
    borderRadius: radius.buttonLarge,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.4)',
  },
  link: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  linkLead: { color: 'rgba(255,255,255,0.7)' },
  linkText: { textDecorationLine: 'underline' },
  pressedIn: { opacity: 0.88, transform: [{ scale: 0.985 }] },
});
