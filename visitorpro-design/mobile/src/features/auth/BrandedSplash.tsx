import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import { t } from '@/i18n';
import { colors, spacing } from '@/theme';

import { BrandMark } from './AuthHeader';

/** Shown while the session is restored from secure storage on app start. */
export function BrandedSplash() {
  return (
    <View style={styles.root} accessibilityLabel={t('splash.restoring')} testID="branded-splash">
      <BrandMark size={72} light />
      <Text variant="bodySmall" color="white" style={styles.tagline}>
        {t('splash.tagline')}
      </Text>
      <ActivityIndicator color={colors.white} style={styles.spinner} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  tagline: { opacity: 0.85 },
  spinner: { marginTop: spacing.xl },
});
