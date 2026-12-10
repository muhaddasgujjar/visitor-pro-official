import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import type { CreateVisitResponse } from '@/api/schema';
import { Avatar, Button, Card, Screen, Text } from '@/components/ui';
import { t } from '@/i18n';
import { useActiveOrg } from '@/store/session';
import { colors, radius, spacing } from '@/theme';

import { formatWhen } from '../format';
import { SendPassCard } from './SendPassCard';

/** The issued gate pass with its QR code: after a walk-in registration or a pre-booking. */
/** `sendable`: a walk-in, whose pass can be sent to the visitor from here by WhatsApp or SMS. */
export function PassView({ result, onDone, notice, sendable = false }: { result: CreateVisitResponse; onDone: () => void; notice?: ReactNode; sendable?: boolean }) {
  const org = useActiveOrg();
  const { visit, pass } = result;
  const site = org?.sites.find((s) => s.id === pass.siteId)?.name ?? '';
  const today = new Date(pass.validFrom).toDateString() === new Date().toDateString();
  const validity = today ? (site ? t('pass.validAt', { site }) : t('pass.validToday')) : t('pass.validOn', { day: formatWhen(pass.validFrom), site });
  const rows: [string, string][] = [
    [t('pass.number'), pass.number],
    [t('pass.host'), visit.hostName ?? t('visit.noHost')],
    [t('pass.validFrom'), formatWhen(pass.validFrom)],
    [t('pass.validUntil'), formatWhen(pass.validTo)],
    [t('pass.purpose'), visit.purpose],
  ];
  return (
    <Screen title={t('pass.title')} footer={<Button label={t('common.done')} onPress={onDone} testID="pass-done" />} testID="pass-screen">
      {notice}
      <Card style={styles.card}>
        <View style={styles.head}>
          <Avatar name={visit.visitor.name} size={52} />
          <View style={styles.flex}>
            <Text variant="headline">{visit.visitor.name}</Text>
            {visit.visitor.company ? (
              <Text variant="caption" color="muted">
                {visit.visitor.company}
              </Text>
            ) : null}
          </View>
        </View>
        <View style={styles.qr} accessible accessibilityLabel={t('pass.qrLabel', { number: pass.number })} testID="pass-qr">
          <QRCode value={pass.qrToken} size={188} color={colors.ink} backgroundColor={colors.surface} />
        </View>
        <Text variant="label" color="success" align="center">
          {validity}
        </Text>
        {rows.map(([label, value]) => (
          <View key={label} style={styles.row}>
            <Text variant="caption" color="muted">
              {label}
            </Text>
            <Text variant="bodyStrong" testID={label === t('pass.number') ? 'pass-number' : undefined}>
              {value}
            </Text>
          </View>
        ))}
      </Card>
      {sendable && visit.visitor.phone ? <SendPassCard pass={pass} phone={visit.visitor.phone} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  qr: { alignSelf: 'center', padding: spacing.lg, borderRadius: radius.cardLarge, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
});
