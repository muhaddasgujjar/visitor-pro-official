import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { friendlyMessage } from '@/api';
import type { InviteChannel, Pass } from '@/api/schema';
import { Banner, Button, Card, Icon, Text, useToast } from '@/components/ui';
import { t } from '@/i18n';
import { useIsOffline } from '@/lib/network';
import { openShare } from '@/lib/shareMessage';
import { colors, spacing } from '@/theme';

import { channelLabel } from '../../passes/format';
import { useResendPass } from '../../passes/queries';

/**
 * After a walk-in registration: send the visitor their pass, as a pre-booking does. The server makes
 * the message (pass number, a one-time code and, when set up, the link to the QR card); with
 * PHONE_MESSAGES=device this phone's WhatsApp or SMS app opens with it filled in, otherwise the server
 * delivers it.
 */
export function SendPassCard({ pass, phone }: { pass: Pass; phone: string }) {
  const send = useResendPass(pass.id);
  const toast = useToast();
  const offline = useIsOffline();
  const [sentVia, setSentVia] = useState<InviteChannel | null>(null);
  const [error, setError] = useState<string | null>(null);

  const go = (channel: 'whatsapp' | 'sms') => {
    setError(null);
    send.mutate(channel, {
      onSuccess: async ({ deliveredVia, share }) => {
        const via = t(channelLabel[share?.channel ?? deliveredVia]);
        if (share) {
          if (!(await openShare(share))) {
            toast.show(t('share.failed', { app: via }), 'warning');
            return;
          }
        }
        setSentVia(share?.channel ?? deliveredVia);
      },
      onError: (e) => setError(friendlyMessage(e)),
    });
  };

  return (
    <Card style={styles.card} testID="send-pass">
      <View style={styles.head}>
        <View style={styles.icon}>
          <Icon name="share" size={18} color="primary" />
        </View>
        <View style={styles.flex}>
          <Text variant="bodyStrong">{t('sendPass.title')}</Text>
          <Text variant="caption" color="muted">
            {t('sendPass.body', { phone })}
          </Text>
        </View>
      </View>
      {sentVia ? <Banner tone="success" text={t('sendPass.sent', { via: t(channelLabel[sentVia]) })} testID="send-pass-sent" /> : null}
      {offline ? <Banner tone="warning" icon="wifiOff" text={t('sendPass.offline')} /> : null}
      {error ? (
        <Text variant="caption" color="danger" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <View style={styles.buttons}>
        <View style={styles.flex}>
          <Button
            label={t('share.whatsapp')}
            size="medium"
            variant={sentVia ? 'line' : 'primary'}
            loading={send.isPending && send.variables === 'whatsapp'}
            disabled={offline || send.isPending}
            onPress={() => go('whatsapp')}
            testID="send-pass-whatsapp"
          />
        </View>
        <View style={styles.flex}>
          <Button
            label={t('share.sms')}
            size="medium"
            variant="line"
            loading={send.isPending && send.variables === 'sms'}
            disabled={offline || send.isPending}
            onPress={() => go('sms')}
            testID="send-pass-sms"
          />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  icon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  buttons: { flexDirection: 'row', gap: spacing.sm },
});
