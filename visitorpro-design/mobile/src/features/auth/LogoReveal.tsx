import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { t } from '@/i18n';

import { NAVY } from './Aurora';
import { LogoMark } from './AuthHeader';

/** How long the intro covers the screen before it starts to leave (ms); Welcome times its parts from it. */
export const REVEAL_MS = 1450;

/**
 * The opening of the app, once per launch: on the night-blue ground of the splash, the logo springs
 * up with a ring of light, the name rises under it, then the whole layer zooms past and fades,
 * uncovering Welcome. Decorative: hidden from screen readers and never takes a touch. `onDone` runs
 * when it has gone (straight away when motion is reduced).
 */
export function LogoReveal({ still, onDone }: { still: boolean; onDone: () => void }) {
  const [logo] = useState(() => new Animated.Value(0));
  const [ring] = useState(() => new Animated.Value(0));
  const [name] = useState(() => new Animated.Value(0));
  const [out] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (still) {
      onDone();
      return;
    }
    const a = Animated.sequence([
      Animated.parallel([
        Animated.spring(logo, { toValue: 1, damping: 11, stiffness: 140, mass: 0.9, useNativeDriver: true }),
        Animated.timing(ring, { toValue: 1, duration: 900, delay: 120, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(name, { toValue: 1, duration: 520, delay: 380, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      ]),
      Animated.delay(Math.max(0, REVEAL_MS - 1020)),
      Animated.timing(out, { toValue: 1, duration: 520, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
    ]);
    a.start(({ finished }) => finished && onDone());
    return () => a.stop();
    // Runs once; onDone is the parent's setter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [still]);

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.root, { opacity: out.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 0.6, 0] }) }]}
      testID="logo-reveal"
    >
      <Animated.View style={[styles.center, { transform: [{ scale: out.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] }) }] }]}>
        <View style={styles.logoBox}>
          <Animated.View
            style={[
              styles.ring,
              {
                opacity: ring.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.55, 0] }),
                transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [0.8, 2.4] }) }],
              },
            ]}
          />
          <Animated.View
            style={{
              opacity: logo.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
              transform: [{ scale: logo.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }) }, { rotate: logo.interpolate({ inputRange: [0, 1], outputRange: ['-12deg', '0deg'] }) }],
            }}
          >
            <LogoMark size={96} />
          </Animated.View>
        </View>
        <Animated.View style={[styles.words, { opacity: name, transform: [{ translateY: name.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }]}>
          <Text variant="display" color="white" style={styles.name}>
            {t('common.appName')}
          </Text>
          <Text variant="caption" style={styles.tagline}>
            {t('splash.tagline')}
          </Text>
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, backgroundColor: NAVY, alignItems: 'center', justifyContent: 'center', zIndex: 10 },
  center: { alignItems: 'center', gap: 20 },
  logoBox: { width: 96, height: 96, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 96, height: 96, borderRadius: 32, borderWidth: 2, borderColor: '#8FB0FF' },
  words: { alignItems: 'center', gap: 4 },
  name: { fontSize: 30, lineHeight: 36, letterSpacing: -0.6 },
  tagline: { color: 'rgba(255,255,255,0.6)', letterSpacing: 2, textTransform: 'uppercase' },
});
