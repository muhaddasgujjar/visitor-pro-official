import { StyleSheet, View } from 'react-native';

import { Icon, Text } from '@/components/ui';
import { t } from '@/i18n';
import { colors, spacing } from '@/theme';

/** Brand mark from the canvas: blue rounded square with the shield, then the app name. */
export function BrandMark({ size = 56, light = false }: { size?: number; light?: boolean }) {
  return (
    <View style={styles.row}>
      <View style={[styles.mark, { width: size, height: size, borderRadius: size * 0.32 }, light && styles.markLight]}>
        <Icon name="shield" size={size * 0.5} color={light ? 'primary' : 'white'} />
      </View>
      <Text variant="title" color={light ? 'white' : 'ink'}>
        {t('common.appName')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  mark: { backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  markLight: { backgroundColor: colors.white },
});
