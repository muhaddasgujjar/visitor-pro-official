import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Avatar, Banner, Button, Card, Icon, Screen, Text, type CardTone, type IconName } from '@/components/ui';
import { t, type TranslationKey } from '@/i18n';
import { useActiveOrg } from '@/store/session';
import { colors, spacing } from '@/theme';

import { formatWhen } from '../visitors/format';
import { useCheckInOutAction, type CheckOutcome } from '../visitors/useCheckInOutAction';
import type { ScanKind, ScanView } from './lookup';

type Look = { tone: CardTone; icon: IconName; title: TranslationKey };

/** How each result looks (FR-12): green to go ahead, amber to redirect, red to stop. */
export const RESULT_LOOK: Readonly<Record<ScanKind, Look>> = {
  valid: { tone: 'success', icon: 'check', title: 'scan.result.valid' },
  expired: { tone: 'warning', icon: 'clock', title: 'scan.result.expired' },
  not_yet_valid: { tone: 'warning', icon: 'clock', title: 'scan.result.notYetValid' },
  wrong_site: { tone: 'warning', icon: 'pin', title: 'scan.result.wrongSite' },
  used: { tone: 'warning', icon: 'ticket', title: 'scan.result.used' },
  blocked: { tone: 'danger', icon: 'warning', title: 'scan.result.blocked' },
  not_found: { tone: 'danger', icon: 'warning', title: 'scan.result.notFound' },
  no_list: { tone: 'warning', icon: 'wifiOff', title: 'scan.result.noList' },
  code_needs_connection: { tone: 'warning', icon: 'wifiOff', title: 'scan.result.codeNeedsConnection' },
};

/** The sentence under the title: what is wrong, and what the guard should do. */
export function resultBody(view: ScanView, siteName: (id: string | null) => string, orgName: string): string {
  const name = view.visitorName ?? '';
  switch (view.result) {
    case 'valid':
      return view.action === 'check_out' ? t('scan.body.validOut', { name }) : t('scan.body.validIn', { name });
    case 'expired':
      return t('scan.body.expired', { when: view.validTo ? formatWhen(view.validTo) : '' });
    case 'not_yet_valid':
      return t('scan.body.notYetValid', { when: view.validFrom ? formatWhen(view.validFrom) : '' });
    case 'wrong_site':
      return t('scan.body.wrongSite', { site: siteName(view.siteId) });
    case 'used':
      return t('scan.body.used');
    case 'blocked':
      return view.blockedBy === 'watchlist' ? t('scan.body.blockedWatchlist') : t('scan.body.blockedRevoked');
    case 'not_found':
      return t('scan.body.notFound', { org: orgName });
    case 'no_list':
      return t('scan.body.noList');
    case 'code_needs_connection':
      return t('scan.body.codeNeedsConnection');
  }
}

export function ScanResultView({ view, onScanAgain, onClose }: { view: ScanView; onScanAgain: () => void; onClose: () => void }) {
  const org = useActiveOrg();
  const action = useCheckInOutAction();
  const [outcome, setOutcome] = useState<CheckOutcome | null>(null);
  const look = RESULT_LOOK[view.result];
  const siteName = (id: string | null) => org?.sites.find((s) => s.id === id)?.name ?? t('scan.otherSite');
  const canConfirm = view.result === 'valid' && view.action && view.visitId && view.orgId && !outcome;

  const confirm = async () => {
    if (!view.visitId || !view.orgId || !view.action) return;
    const r = await action.run(view.action === 'check_in' ? 'in' : 'out', { visitId: view.visitId, orgId: view.orgId, name: view.visitorName ?? '' });
    if (r !== 'failed') setOutcome(r);
  };

  const rows: [string, string][] = [
    [t('pass.number'), view.passNumber ?? ''],
    [t('pass.host'), view.hostName ?? t('visit.noHost')],
    [t('scan.validWindow'), view.validFrom && view.validTo ? `${formatWhen(view.validFrom)} – ${formatWhen(view.validTo)}` : ''],
    [t('scan.site'), view.siteId ? siteName(view.siteId) : ''],
  ].filter((r): r is [string, string] => !!r[1]);

  const footer = canConfirm ? (
    <View style={styles.footer}>
      <Button
        label={view.action === 'check_out' ? t('scan.confirmOut', { name: view.visitorName ?? '' }) : t('scan.confirmIn', { name: view.visitorName ?? '' })}
        icon="check"
        loading={action.busy}
        onPress={() => void confirm()}
        testID="scan-confirm"
      />
      <Button label={t('scan.again')} variant="line" onPress={onScanAgain} testID="scan-again" />
    </View>
  ) : (
    <View style={styles.footer}>
      <Button label={outcome ? t('scan.next') : t('scan.again')} icon="scan" onPress={onScanAgain} testID="scan-again" />
      {outcome && view.visitId ? (
        <Button label={t('scan.openVisitor')} variant="line" onPress={() => router.replace({ pathname: '/visit/[id]', params: { id: view.visitId! } })} testID="scan-open-visit" />
      ) : null}
    </View>
  );

  return (
    <Screen title={t('scan.resultTitle')} onBack={onClose} footer={footer} testID="scan-result">
      <Card tone={look.tone} style={styles.card} testID={`scan-result-${view.result}`}>
        <View style={[styles.badge, { backgroundColor: badgeColor[look.tone] }]}>
          <Icon name={look.icon} size={30} color="white" />
        </View>
        <Text variant="title" align="center" accessibilityRole="header" testID="scan-result-title">
          {t(look.title)}
        </Text>
        <Text variant="body" align="center" color="inkSoft" testID="scan-result-body">
          {resultBody(view, siteName, org?.name ?? '')}
        </Text>
      </Card>

      {view.visitorName ? (
        <Card style={styles.card}>
          <View style={styles.person}>
            <Avatar name={view.visitorName} size={48} />
            <View style={styles.flex}>
              <Text variant="headline" testID="scan-visitor">
                {view.visitorName}
              </Text>
              {view.company ? (
                <Text variant="caption" color="muted">
                  {view.company}
                </Text>
              ) : null}
            </View>
          </View>
          {rows.map(([label, value]) => (
            <View key={label} style={styles.row}>
              <Text variant="caption" color="muted">
                {label}
              </Text>
              <Text variant="bodyStrong" style={styles.value}>
                {value}
              </Text>
            </View>
          ))}
        </Card>
      ) : null}

      {view.offlineListAt ? <Banner tone="info" icon="wifiOff" text={t('scan.checkedOffline', { time: formatWhen(view.offlineListAt) })} testID="scan-checked-offline" /> : null}
      {outcome === 'done' ? (
        <Banner tone="success" text={t(view.action === 'check_out' ? 'visit.checkedOutToast' : 'visit.checkedInToast', { name: view.visitorName ?? '' })} testID="scan-done" />
      ) : null}
      {outcome === 'queued' ? <Banner tone="warning" icon="wifiOff" text={t('scan.queued', { name: view.visitorName ?? '' })} testID="scan-queued" /> : null}
    </Screen>
  );
}

const badgeColor: Record<CardTone, string> = {
  success: colors.successAccent,
  warning: colors.warning,
  danger: colors.danger,
  primary: colors.primary,
  default: colors.inkSoft,
};

const styles = StyleSheet.create({
  card: { gap: spacing.md, marginBottom: spacing.md },
  badge: { alignSelf: 'center', width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  person: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  value: { flexShrink: 1, textAlign: 'right' },
  footer: { gap: spacing.sm },
});
