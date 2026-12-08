import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { friendlyMessage } from '@/api/errors';
import { t } from '@/i18n';
import { useIsOffline } from '@/lib/network';
import { colors, radius, spacing } from '@/theme';

import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export function LoadingState({ label = t('common.loading') }: { label?: string }) {
  return (
    <View style={styles.center} accessibilityRole="progressbar" accessibilityLabel={label} testID="state-loading">
      <ActivityIndicator color={colors.primary} size="large" />
      <Text variant="caption" color="muted">
        {label}
      </Text>
    </View>
  );
}

export function EmptyState({ icon = 'search', title, body, action }: { icon?: IconName; title: string; body?: string; action?: ReactNode }) {
  return (
    <View style={styles.center} testID="state-empty">
      <View style={styles.iconWrap}>
        <Icon name={icon} size={28} color="primaryDark" />
      </View>
      <Text variant="headline" align="center">
        {title}
      </Text>
      {body ? (
        <Text variant="bodySmall" color="muted" align="center">
          {body}
        </Text>
      ) : null}
      {action ? <View style={styles.action}>{action}</View> : null}
    </View>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const offline = useIsOffline();
  return (
    <View style={styles.center} testID="state-error">
      <View style={[styles.iconWrap, styles.dangerWrap]}>
        <Icon name={offline ? 'wifiOff' : 'warning'} size={28} color="danger" />
      </View>
      <Text variant="headline" align="center">
        {offline ? t('states.offlineTitle') : t('states.errorTitle')}
      </Text>
      <Text variant="bodySmall" color="muted" align="center">
        {offline ? t('states.offlineBody') : friendlyMessage(error)}
      </Text>
      {onRetry ? (
        <View style={styles.action}>
          <Button label={t('common.retry')} variant="soft" size="medium" icon="refresh" fullWidth={false} onPress={onRetry} />
        </View>
      ) : null}
    </View>
  );
}

/** Thin strip shown at the top of a screen while the device has no connection. */
export function OfflineBanner({ message = t('states.offlineBanner') }: { message?: string }) {
  const offline = useIsOffline();
  if (!offline) return null;
  return (
    <View style={styles.offline} accessibilityRole="alert" accessibilityLiveRegion="polite" testID="state-offline">
      <Icon name="wifiOff" size={16} color="warning" />
      <Text variant="micro" color="warning" style={styles.flex}>
        {message}
      </Text>
    </View>
  );
}

type QueryViewProps<T> = {
  query: Pick<UseQueryResult<T>, 'data' | 'error' | 'isPending' | 'refetch'>;
  isEmpty?: (data: T) => boolean;
  empty?: ReactNode;
  loadingLabel?: string;
  children: (data: T) => ReactNode;
};

/** Renders the loading, error, empty or data state of a query: every list screen uses it. */
export function QueryView<T>({ query, isEmpty, empty, loadingLabel, children }: QueryViewProps<T>) {
  // Data already on the phone wins over a failed refresh: offline, the screen keeps the last result
  // and the offline strip says why it may be old.
  if (query.data === undefined) {
    if (query.error) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
    return <LoadingState label={loadingLabel} />;
  }
  if (isEmpty?.(query.data)) return <>{empty}</>;
  return <>{children(query.data)}</>;
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingVertical: spacing.xxxl, paddingHorizontal: spacing.xl },
  // A compact button keeps its own width; centred under the text (alignSelf flex-start would push it left).
  action: { alignSelf: 'center' },
  iconWrap: { width: 64, height: 64, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  dangerWrap: { backgroundColor: colors.dangerSoft },
  offline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.warningSoft,
    borderRadius: radius.chipRect - 2,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  flex: { flex: 1 },
});

/** A screen the member's role may not open (a link or a push can still lead there). */
export function NotAllowedState() {
  return (
    <View style={styles.center} testID="state-not-allowed">
      <View style={styles.iconWrap}>
        <Icon name="lock" size={28} color="primaryDark" />
      </View>
      <Text variant="headline" align="center">
        {t('states.notAllowedTitle')}
      </Text>
      <Text variant="bodySmall" color="muted" align="center">
        {t('states.notAllowedBody')}
      </Text>
    </View>
  );
}
