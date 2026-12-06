import { router, useLocalSearchParams } from 'expo-router';
import { Share, StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import type { PassDetail, PassStatus } from '@/api/schema';
import { Avatar, Banner, Button, Card, QueryView, Screen, Text } from '@/components/ui';
import { t, type TranslationKey } from '@/i18n';
import { colors, radius, spacing } from '@/theme';

import { formatWhen } from '../visitors/format';
import { channelLabel } from './format';
import { PassStatusPill } from './PassesScreen';
import { usePassDetail } from './queries';

/** A gate pass: its QR while it can be used, its window, and who it is for (FR-11). */
export function PassDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const detail = usePassDetail(id);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/passes'));
  return (
    <Screen title={t('pass.title')} onBack={back} testID="pass-detail">
      <QueryView query={detail}>{(p) => <PassBody pass={p} />}</QueryView>
    </Screen>
  );
}

const notUsable: Record<Exclude<PassStatus, 'active'>, TranslationKey> = {
  used: 'pass.notUsable.used',
  expired: 'pass.notUsable.expired',
  revoked: 'pass.notUsable.revoked',
};

/** The text a member can send on: the pass number and window, never the QR token. */
export function shareText(p: PassDetail): string {
  return t('pass.shareText', { number: p.number, name: p.visitorName, from: formatWhen(p.validFrom), to: formatWhen(p.validTo), site: p.siteName });
}

function PassBody({ pass }: { pass: PassDetail }) {
  const rows: [string, string][] = [
    [t('pass.number'), pass.number],
    [t('pass.host'), pass.hostName ?? t('visit.noHost')],
    [t('pass.validFrom'), formatWhen(pass.validFrom)],
    [t('pass.validUntil'), formatWhen(pass.validTo)],
    [t('scan.site'), pass.siteName],
    [t('pass.purpose'), pass.purpose],
  ];
  if (pass.deliveredVia) rows.push([t('pass.sentBy'), t(channelLabel[pass.deliveredVia])]);
  return (
    <View style={styles.body}>
      <Card style={styles.card}>
        <View style={styles.head}>
          <Avatar name={pass.visitorName} size={52} />
          <View style={styles.flex}>
            <Text variant="headline">{pass.visitorName}</Text>
            {pass.company ? (
              <Text variant="caption" color="muted">
                {pass.company}
              </Text>
            ) : null}
          </View>
          <PassStatusPill status={pass.status} />
        </View>
        {pass.status === 'active' ? (
          <View style={styles.qr} accessible accessibilityLabel={t('pass.qrLabel', { number: pass.number })} testID="pass-qr">
            <QRCode value={pass.qrToken} size={188} color={colors.ink} backgroundColor={colors.surface} />
          </View>
        ) : (
          <Banner tone={pass.status === 'revoked' ? 'danger' : 'warning'} text={t(notUsable[pass.status])} testID="pass-not-usable" />
        )}
        {rows.map(([label, value]) => (
          <View key={label} style={styles.row}>
            <Text variant="caption" color="muted">
              {label}
            </Text>
            <Text variant="bodyStrong" style={styles.value} testID={label === t('pass.number') ? 'pass-number' : undefined}>
              {value}
            </Text>
          </View>
        ))}
      </Card>
      {pass.status === 'active' ? <Button label={t('pass.share')} variant="line" icon="mail" onPress={() => void Share.share({ message: shareText(pass) })} testID="pass-share" /> : null}
      <Button label={t('pass.openVisitor')} variant="soft" onPress={() => router.push({ pathname: '/visit/[id]', params: { id: pass.visitId } })} testID="pass-open-visit" />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md },
  card: { gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  qr: { alignSelf: 'center', padding: spacing.lg, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  value: { flexShrink: 1, textAlign: 'right' },
});
