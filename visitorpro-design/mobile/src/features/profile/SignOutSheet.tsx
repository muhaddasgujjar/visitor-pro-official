import { StyleSheet, View } from 'react-native';

import { Banner, Button, Sheet, Text } from '@/components/ui';
import { signOut } from '@/features/auth/session';
import { t } from '@/i18n';
import { useIsOffline } from '@/lib/network';
import { flushQueue, useMyQueue, useQueueStore } from '@/offline/queue';
import { spacing } from '@/theme';

/**
 * Sign-out with items still on this phone (Milestone 8, queue edge case). They are kept, and only this
 * member can send them: they sync the next time they sign in here. Online, the member can sync first.
 */
export function SignOutSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const items = useMyQueue();
  const syncing = useQueueStore((s) => s.syncing);
  const offline = useIsOffline();
  const pending = items.filter((i) => i.status === 'pending').length;
  const failed = items.length - pending;
  return (
    <Sheet visible={visible} onClose={onClose} title={t('signOut.unsyncedTitle')}>
      <View style={styles.body} testID="signout-sheet">
        <Text variant="body" testID="signout-body">
          {items.length === 0 ? t('signOut.allSynced') : t('signOut.unsyncedBody', { count: items.length })}
        </Text>
        {failed > 0 ? <Banner tone="danger" text={t('signOut.failedNote', { count: failed })} /> : null}
        {offline ? <Banner tone="warning" text={t('signOut.offlineNote')} /> : null}
        <Button
          label={t('signOut.syncFirst')}
          icon="refresh"
          loading={syncing}
          disabled={offline || syncing || pending === 0}
          onPress={() => void flushQueue()}
          testID="signout-sync"
        />
        <Button label={t('signOut.anyway')} variant="line" onPress={() => void signOut()} testID="signout-anyway" />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({ body: { gap: spacing.md } });
