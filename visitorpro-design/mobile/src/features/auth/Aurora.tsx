/**
 * The deep-blue ground of the account screens: brand navy with slow drifting glows and a faint dot
 * grid, like light moving across a lobby at night. Purely decorative; still when motion is reduced.
 */
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Pattern, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useReducedMotion } from '@/lib/motion';

export const NAVY = '#081436';
const NAVY_DEEP = '#040A1F';

type Glow = { color: string; size: number; x: number; y: number; dx: number; dy: number; ms: number; opacity: number };
const GLOWS: Glow[] = [
  { color: '#2456E8', size: 1.25, x: -0.45, y: -0.18, dx: 46, dy: 34, ms: 9000, opacity: 0.75 },
  { color: '#5B8CFF', size: 0.9, x: 0.42, y: 0.12, dx: -38, dy: 44, ms: 11500, opacity: 0.5 },
  { color: '#1F9B73', size: 0.8, x: -0.1, y: 0.62, dx: 30, dy: -36, ms: 13000, opacity: 0.28 },
];

function GlowBlob({ glow, i, still }: { glow: Glow; i: number; still: boolean }) {
  const { width, height } = useWindowDimensions();
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (still) return;
    const ease = Easing.inOut(Easing.sin);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: glow.ms, easing: ease, useNativeDriver: true }),
        Animated.timing(t, { toValue: 0, duration: glow.ms, easing: ease, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [t, glow.ms, still]);
  const size = width * glow.size;
  const translateX = t.interpolate({ inputRange: [0, 1], outputRange: [0, glow.dx] });
  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [0, glow.dy] });
  const id = `glow${i}`;
  return (
    <Animated.View
      style={[styles.blob, { width: size, height: size, left: width * (0.5 + glow.x) - size / 2, top: height * (0.3 + glow.y) - size / 2, transform: [{ translateX }, { translateY }] }]}
    >
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={glow.color} stopOpacity={glow.opacity} />
            <Stop offset="1" stopColor={glow.color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

export function Aurora() {
  const still = useReducedMotion();
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <LinearGradient id="ground" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={NAVY} />
            <Stop offset="1" stopColor={NAVY_DEEP} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#ground)" />
      </Svg>
      {GLOWS.map((g, i) => (
        <GlowBlob key={i} glow={g} i={i} still={still} />
      ))}
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <Pattern id="dots" x="0" y="0" width="22" height="22" patternUnits="userSpaceOnUse">
            <Circle cx="2" cy="2" r="1" fill="#FFFFFF" fillOpacity={0.07} />
          </Pattern>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#dots)" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  blob: { position: 'absolute' },
});
