import { Image, StyleSheet, View } from 'react-native';

import { colors } from '@/theme';

import { Text } from './Text';

/** Soft avatar tints used in the canvas visitor and team lists. */
export const avatarTints = ['#DCE6FF', '#FFE0C2', '#D8F3E6', '#E3D8FF', '#FFDCE3', '#FFF1C2'] as const;

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '--';
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}

/** Stable tint per name so a person keeps the same colour across screens. */
export function tintFor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  return avatarTints[Math.abs(hash) % avatarTints.length] ?? avatarTints[0];
}

type AvatarProps = {
  name: string;
  size?: number;
  uri?: string;
  /** Background override, e.g. an organization-type colour for the org badge. */
  color?: string;
  /** Use a rounded square (organization badge) instead of a circle. */
  square?: boolean;
};

export function Avatar({ name, size = 48, uri, color, square = false }: AvatarProps) {
  const bg = color ?? tintFor(name);
  const onDark = !!color;
  const shape = { width: size, height: size, borderRadius: square ? size * 0.3 : size / 2 };
  if (uri) {
    return <Image source={{ uri }} style={[styles.base, shape]} accessibilityLabel={name} />;
  }
  return (
    <View style={[styles.base, shape, { backgroundColor: bg }]} accessible accessibilityRole="image" accessibilityLabel={name}>
      <Text
        variant="label"
        weight="extrabold"
        color={onDark ? 'white' : 'ink'}
        style={{ fontSize: Math.round(size * 0.36), lineHeight: Math.round(size * 0.46) }}
        allowFontScaling={false}
      >
        {initialsOf(name)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: colors.surfaceTint },
});
