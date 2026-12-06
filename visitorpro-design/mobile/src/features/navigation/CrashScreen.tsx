import type { ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Icon, Text } from '@/components/ui';
import { t } from '@/i18n';
import { reportError } from '@/lib/crashReporting';
import { colors, spacing } from '@/theme';

/**
 * Shown by the root error boundary when a screen throws while rendering. The error goes to crash
 * reporting (scrubbed); the user sees no technical detail and can try again. Queued items are in
 * SQLite, so nothing waiting to sync is lost.
 */
export function CrashScreen({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    reportError(error);
  }, [error]);
  return (
    <View style={styles.root} testID="crash-screen" accessibilityRole="alert">
      <View style={styles.icon}>
        <Icon name="warning" size={32} color="danger" />
      </View>
      <Text variant="headline" align="center">
        {t('crash.title')}
      </Text>
      <Text variant="body" color="muted" align="center">
        {t('crash.body')}
      </Text>
      <Button label={t('common.retry')} icon="refresh" fullWidth={false} onPress={() => void retry()} testID="crash-retry" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.xxl, backgroundColor: colors.bg },
  icon: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.dangerSoft, alignItems: 'center', justifyContent: 'center' },
});
