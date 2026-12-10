import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { t } from '@/i18n';

import { NAVY } from './Aurora';
import { LogoMark } from './AuthHeader';

/**
 * Shown while the session is restored from secure storage on app start: the logo alone on the
 * night-blue ground, the same first frame as Welcome's logo reveal, so the two run on as one.
 */
export function BrandedSplash() {
  return (
    <View style={styles.root} accessibilityLabel={t('splash.restoring')} testID="branded-splash">
      <LogoMark size={96} />
      <ActivityIndicator color="rgba(255,255,255,0.7)" style={styles.spinner} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: NAVY, alignItems: 'center', justifyContent: 'center' },
  spinner: { position: 'absolute', bottom: 72 },
});
