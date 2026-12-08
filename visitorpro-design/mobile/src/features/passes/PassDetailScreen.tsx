import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { friendlyMessage } from '@/api/errors';
import type { InviteChannel, PassDetail, PassStatus } from '@/api/schema';
import { Avatar, Banner, Button, Card, Chip, Input, QueryView, Screen, Sheet, Text, useToast } from '@/components/ui';
import { t, type TranslationKey } from '@/i18n';
import { useIsOffline } from '@/lib/network';
import { openShare } from '@/lib/shareMessage';
import { can } from '@/lib/permissions';
import { useRole, useSessionStore } from '@/store/session';
import { colors, radius, spacing } from '@/theme';

import { formatWhen } from '../visitors/format';
import { channelLabel } from './format';
import { PassStatusPill } from './PassesScreen';
import { usePassDetail, useResendPass, useRevokePass } from './queries';
import { canRevoke, defaultResendChannel, REVOKE_REASON_MIN, revokeReasonOk } from './rules';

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
  const role = useRole();
  const userId = useSessionStore((s) => s.user?.id ?? null);
  const [sheet, setSheet] = useState<'revoke' | 'resend' | null>(null);
  const mayRevoke = !!role && canRevoke(role, userId, pass);
  const mayResend = !!role && can(role, 'visitor.register') && pass.resendChannels.length > 0;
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
          <Banner
            tone={pass.status === 'revoked' ? 'danger' : 'warning'}
            text={pass.status === 'revoked' && pass.revokedReason ? t('pass.revokedBecause', { reason: pass.revokedReason, name: pass.revokedByName ?? '' }) : t(notUsable[pass.status])}
            testID="pass-not-usable"
          />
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
      {mayResend ? <Button label={t('pass.resend')} variant="line" icon="refresh" onPress={() => setSheet('resend')} testID="pass-resend" /> : null}
      <Button label={t('pass.openVisitor')} variant="soft" onPress={() => router.push({ pathname: '/visit/[id]', params: { id: pass.visitId } })} testID="pass-open-visit" />
      {mayRevoke ? <Button label={t('pass.revoke')} variant="line" icon="close" onPress={() => setSheet('revoke')} testID="pass-revoke" /> : null}
      <RevokeSheet pass={pass} visible={sheet === 'revoke'} onClose={() => setSheet(null)} />
      <ResendSheet pass={pass} visible={sheet === 'resend'} onClose={() => setSheet(null)} />
    </View>
  );
}

/** Revoke with a reason (Milestone 7). The server writes the audit entry; gates drop the pass on their next sync. */
function RevokeSheet({ pass, visible, onClose }: { pass: PassDetail; visible: boolean; onClose: () => void }) {
  const revoke = useRevokePass(pass.id);
  const toast = useToast();
  const offline = useIsOffline();
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = () => {
    setReason('');
    setTried(false);
    setError(null);
    onClose();
  };
  const submit = () => {
    setTried(true);
    if (!revokeReasonOk(reason) || offline) return;
    setError(null);
    revoke.mutate(reason.trim(), {
      onSuccess: () => {
        toast.show(t('pass.revoked', { number: pass.number }), 'success');
        close();
      },
      onError: (e) => setError(friendlyMessage(e)),
    });
  };
  return (
    <Sheet visible={visible} onClose={close} title={t('pass.revokeTitle', { number: pass.number })}>
      <View style={styles.sheet} testID="pass-revoke-sheet">
        <Text variant="bodySmall" color="inkSoft">
          {t('pass.revokeBody', { name: pass.visitorName })}
        </Text>
        <Input
          label={t('pass.revokeReason')}
          placeholder={t('pass.revokeReasonPlaceholder')}
          value={reason}
          onChangeText={setReason}
          multiline
          error={tried && !revokeReasonOk(reason) ? t('pass.revokeReasonNeeded', { min: REVOKE_REASON_MIN }) : undefined}
          testID="pass-revoke-reason"
        />
        {offline ? <Banner tone="warning" icon="wifiOff" text={t('pass.revokeOffline')} /> : null}
        {error ? (
          <Text variant="caption" color="danger" accessibilityRole="alert" testID="pass-revoke-error">
            {error}
          </Text>
        ) : null}
        <View style={styles.buttons}>
          <View style={styles.flex}>
            <Button label={t('common.cancel')} variant="line" onPress={close} />
          </View>
          <View style={styles.flex}>
            <Button label={t('pass.revokeConfirm')} variant="danger" loading={revoke.isPending} disabled={offline} onPress={submit} testID="pass-revoke-confirm" />
          </View>
        </View>
      </View>
    </Sheet>
  );
}

/** Resend the invite by the same channel or another (Milestone 7); the server audits it. */
function ResendSheet({ pass, visible, onClose }: { pass: PassDetail; visible: boolean; onClose: () => void }) {
  const resend = useResendPass(pass.id);
  const toast = useToast();
  const offline = useIsOffline();
  const [picked, setPicked] = useState<InviteChannel | null>(null);
  const channel = picked ?? defaultResendChannel(pass);
  const [error, setError] = useState<string | null>(null);
  const close = () => {
    setPicked(null);
    setError(null);
    onClose();
  };
  const submit = () => {
    if (!channel || offline) return;
    setError(null);
    resend.mutate(channel, {
      onSuccess: async ({ deliveredVia, share }) => {
        if (share) {
          // The server left WhatsApp or SMS to this phone: open it with the new code filled in.
          const via = t(channelLabel[share.channel]);
          if (await openShare(share)) toast.show(t('pass.resentShare', { via }), 'success');
          else toast.show(t('share.failed', { app: via }), 'warning');
          close();
          return;
        }
        toast.show(t(deliveredVia === channel ? 'pass.resent' : 'pass.resentFallback', { via: t(channelLabel[deliveredVia]) }), deliveredVia === channel ? 'success' : 'warning');
        close();
      },
      onError: (e) => setError(friendlyMessage(e)),
    });
  };
  return (
    <Sheet visible={visible} onClose={close} title={t('pass.resendTitle')}>
      <View style={styles.sheet} testID="pass-resend-sheet">
        <Text variant="bodySmall" color="inkSoft">
          {t('pass.resendBody', { name: pass.visitorName, number: pass.number })}
        </Text>
        <View style={styles.buttons}>
          {pass.resendChannels.map((c) => (
            <View key={c} style={styles.flex}>
              <Chip label={t(channelLabel[c])} selected={channel === c} onPress={() => setPicked(c)} />
            </View>
          ))}
        </View>
        {pass.resendChannels.includes('email') ? null : (
          <Text variant="caption" color="muted">
            {t('pass.resendNoEmail')}
          </Text>
        )}
        {offline ? <Banner tone="warning" icon="wifiOff" text={t('pass.resendOffline')} /> : null}
        {error ? (
          <Text variant="caption" color="danger" accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        <Button label={channel ? t('pass.resendBy', { via: t(channelLabel[channel]) }) : t('pass.resend')} loading={resend.isPending} disabled={offline || !channel} onPress={submit} testID="pass-resend-send" />
      </View>
    </Sheet>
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
  sheet: { gap: spacing.md },
  buttons: { flexDirection: 'row', gap: spacing.sm },
});
