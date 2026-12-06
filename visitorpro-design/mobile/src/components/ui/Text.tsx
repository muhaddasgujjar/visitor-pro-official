import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { colors, fontFamily, maxFontScale, typography, type ColorName, type FontWeightName, type TypographyVariant } from '@/theme';

export type TextProps = RNTextProps & {
  variant?: TypographyVariant;
  color?: ColorName;
  weight?: FontWeightName;
  align?: 'auto' | 'left' | 'right' | 'center';
};

/** App text: Plus Jakarta Sans, theme type scale, scales with the system text size. */
export function Text({ variant = 'body', color = 'ink', weight, align, style, ...rest }: TextProps) {
  const type = typography[variant];
  return (
    <RNText
      maxFontSizeMultiplier={maxFontScale}
      {...rest}
      style={[
        {
          fontFamily: fontFamily[weight ?? type.weight],
          fontSize: type.fontSize,
          lineHeight: type.lineHeight,
          letterSpacing: type.letterSpacing,
          color: colors[color],
          textAlign: align,
        },
        style,
      ]}
    />
  );
}
