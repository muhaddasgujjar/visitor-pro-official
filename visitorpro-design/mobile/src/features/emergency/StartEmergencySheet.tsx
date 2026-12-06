import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { friendlyMessage } from '@/api/errors';
import { Banner, Button, Sheet, Text, useToast } from '@/components/ui';
import { t } from '@/i18n';
import { useIsOffline } from '@/lib/network';
import { useActiveOrg } from '@/store/session';
import { spacing } from '@/theme';

import { useStartEmergency } from './queries';

/** Confirmation before emergency mode: it alerts everyone in the organization. */
export function StartEmergencySheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const start = useStartEmergency();
  const toast = useToast();
  const offline = useIsOffline();
  const org = useActiveOrg();
  return (
    <Sheet visible={visible} onClose={onClose} title={t('emergency.startTitle')}>
      <View style={styles.gap} testID="emergency-start-sheet">
        <Text variant="bodySmall" color="muted">
          {t('emergency.startBody', { org: org?.name ?? '' })}
        </Text>
        {offline ? <Banner tone="warning" icon="wifiOff" text={t('emergency.startOffline')} /> : null}
        <Button
          label={t('emergency.startConfirm')}
          variant="danger"
          icon="siren"
          disabled={offline}
          loading={start.isPending}
          onPress={() =>
            start.mutate(undefined, {
              onSuccess: () => {
                onClose();
                router.push('/emergency');
              },
              onError: (e) => toast.show(friendlyMessage(e), 'warning'),
            })
          }
          testID="emergency-start-confirm"
        />
        <Button label={t('common.cancel')} variant="line" onPress={onClose} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({ gap: { gap: spacing.md } });
