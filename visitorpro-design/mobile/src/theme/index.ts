/**
 * VisitorPro theme. The single source of design tokens for the app.
 * Raw values come from tokens.json (a copy of /tokens/tokens.json, kept in sync by a test);
 * the type scale, spacing and shadows are taken from the design canvas (Main.dc.html).
 */
import type { TextStyle, ViewStyle } from 'react-native';

import tokens from './tokens.json';

export const colors = {
  ...tokens.color,
  /** Chip text and secondary dark text used across the canvas. */
  chipInk: '#2D3A5C',
  /** Neutral status pill (Checked out). */
  neutralSoft: '#E8ECF5',
  /** Toast and dark surfaces (scan screen). */
  overlay: 'rgba(15,27,61,0.5)',
  /** Warning icon colour on the dark toast. */
  warningBright: '#FFB84D',
  white: '#FFFFFF',
} as const;

export type ColorName = keyof typeof colors;

export const orgTypeColors = tokens.orgTypeColors;

export const radius = {
  ...tokens.radius,
  /** Cards in the canvas use 22; tokens.json lists 20 as the base card radius. */
  cardLarge: 22,
  input: 16,
  chipRect: 14,
  iconButton: 14,
  fab: 22,
  buttonLarge: 18,
  pill: 999,
} as const;

/** Minimum touch target in points (PRD non-functional requirements). */
export const touchTarget = tokens.touchTarget;

export const spacing = {
  xxs: 4,
  xs: 6,
  sm: 8,
  md: 12,
  lg: 14,
  xl: 16,
  xxl: 22,
  xxxl: 28,
  /** Horizontal screen padding used on every canvas screen. */
  screen: 22,
} as const;

export const fontFamily = {
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
} as const;

export type FontWeightName = keyof typeof fontFamily;

type TypeStyle = Pick<TextStyle, 'fontSize' | 'lineHeight' | 'letterSpacing'> & {
  weight: FontWeightName;
};

/** Type scale measured from the canvas. Sizes scale with the system text size. */
export const typography = {
  display: { fontSize: 28, lineHeight: 34, letterSpacing: -0.6, weight: 'extrabold' },
  title: { fontSize: 22, lineHeight: 28, letterSpacing: -0.4, weight: 'extrabold' },
  sheetTitle: { fontSize: 21, lineHeight: 27, letterSpacing: -0.4, weight: 'extrabold' },
  headline: { fontSize: 17, lineHeight: 23, letterSpacing: -0.2, weight: 'extrabold' },
  button: { fontSize: 16, lineHeight: 22, letterSpacing: 0, weight: 'bold' },
  bodyStrong: { fontSize: 15, lineHeight: 21, letterSpacing: 0, weight: 'bold' },
  body: { fontSize: 15, lineHeight: 21, letterSpacing: 0, weight: 'semibold' },
  bodySmall: { fontSize: 14, lineHeight: 20, letterSpacing: 0, weight: 'medium' },
  label: { fontSize: 13, lineHeight: 18, letterSpacing: 0, weight: 'bold' },
  caption: { fontSize: 13, lineHeight: 18, letterSpacing: 0, weight: 'medium' },
  micro: { fontSize: 12, lineHeight: 16, letterSpacing: 0, weight: 'bold' },
  tab: { fontSize: 11, lineHeight: 14, letterSpacing: 0, weight: 'bold' },
} as const satisfies Record<string, TypeStyle>;

export type TypographyVariant = keyof typeof typography;

/** Cap for dynamic type so layouts stay usable at the largest accessibility sizes. */
export const maxFontScale = 2;
/**
 * Milestone 8: cap for labels in fixed-size chrome (tab labels, count badges, chart axis), which would
 * clip at 2x. Their meaning is also in the accessibility label, so screen readers lose nothing.
 */
export const compactFontScale = 1.3;

export const shadows = {
  primary: {
    shadowColor: tokens.color.primary,
    shadowOpacity: 0.28,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  danger: {
    shadowColor: tokens.color.danger,
    shadowOpacity: 0.25,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  fab: {
    shadowColor: tokens.color.primary,
    shadowOpacity: 0.4,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  card: {
    shadowColor: tokens.color.ink,
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
} as const satisfies Record<string, ViewStyle>;

export const theme = {
  colors,
  orgTypeColors,
  radius,
  spacing,
  fontFamily,
  typography,
  shadows,
  touchTarget,
  maxFontScale,
  compactFontScale,
} as const;

export type Theme = typeof theme;
