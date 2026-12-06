import { router, useCanGoBack } from 'expo-router';
import { useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { newIdempotencyKey } from '@/api';
import { friendlyMessage } from '@/api/errors';
import type { EquipmentPass } from '@/api/schema';
import { Banner, Button, Card, Input, QueryView, Screen, Sheet, Text, useToast } from '@/components/ui';
import { formatWhen } from '@/features/visitors/format';
import { t } from '@/i18n';
import { can } from '@/lib/permissions';
import { useSecureScreen } from '@/lib/secureScreen';
import { discardItem, retryItem, useQueuedReturns } from '@/offline/queue';
import { SyncBanner, WaitingBadge } from '@/offline/SyncBanner';
import { useRole } from '@/store/session';
import { colors, radius, spacing } from '@/theme';

import { EquipmentStatusPill, InfoRow } from './components';
import { useEquipmentDetail, useReopen, useRevealDriverId } from './queries';
import { vehicleLabel } from './rules';

const back = () => (router.canGoBack() ? router.back() : router.replace('/equipment'));

/**
 * Equipment pass (PRD section 5): QR while out on site, driver (CNIC masked until an audited tap),
 * vehicle and crew, items listed against counted, entry and return photos, the linked visit, and the
 * return checks so far. Guards and admins verify the return; an admin can re-open a closed pass.
 */
export function EquipmentDetailScreen({ id }: { id: string }) {
  // Rule 2: shows the driver's ID number on request.
  useSecureScreen();
  const canGoBack = useCanGoBack();
  const pass = useEquipmentDetail(id);
  return (
    <Screen title={t('equipment.title')} onBack={canGoBack ? () => router.back() : () => router.replace('/equipment')} testID="equipment-screen">
      <SyncBanner />
      <QueryView query={pass}>{(e) => <PassBody pass={e} />}</QueryView>
    </Screen>
  );
}

function PassBody({ pass }: { pass: EquipmentPass }) {
  const role = useRole();
  const toast = useToast();
  const reveal = useRevealDriverId(pass.id);
  const reopen = useReopen(pass.id);
  const [revealed, setRevealed] = useState<string | null>(null);
  const [reopening, setReopening] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState(false);
  const [reopenKey, setReopenKey] = useState(newIdempotencyKey);
  const queued = useQueuedReturns(pass.id);
  const waiting = queued.find((i) => i.status === 'pending');
  const failed = queued.find((i) => i.status === 'failed');

  const out = pass.status === 'out_on_site';
  const canVerify = !!role && can(role, 'equipment.verify');
  const canReveal = !!role && can(role, 'id.view');
  const canReopen = !!role && can(role, 'equipment.reopen');
  const crew = pass.helper ? t('eq.crewLine', { people: pass.people, helper: pass.helper }) : pass.people > 1 ? String(pass.people) : t('eq.driverOnly');

  const doReveal = () =>
    reveal.mutate(undefined, {
      onSuccess: (r) => setRevealed(r.idNumber),
      onError: (e) => toast.show(friendlyMessage(e), 'warning'),
    });

  const doReopen = () => {
    if (reason.trim().length < 3) {
      setReasonError(true);
      return;
    }
    reopen.mutate(
      { reason: reason.trim(), key: reopenKey },
      {
        onSuccess: () => {
          setReopening(false);
          setReason('');
          setReopenKey(newIdempotencyKey());
          toast.show(t('eq.reopened', { number: pass.number }), 'success');
        },
        onError: (e) => toast.show(friendlyMessage(e), 'warning'),
      },
    );
  };

  return (
    <View style={styles.body}>
      <Card style={styles.hero}>
        <View style={styles.heroHead}>
          <View style={styles.flex}>
            <Text variant="title" testID="equipment-number">
              {pass.number}
            </Text>
            <Text variant="bodySmall" color="muted">
              {`${pass.plate} · ${vehicleLabel(pass.vehicleType)}`}
            </Text>
          </View>
          <EquipmentStatusPill status={pass.status} />
        </View>
        {out ? (
          <View style={styles.qr} accessible accessibilityRole="image" accessibilityLabel={t('eq.qrLabel', { number: pass.number })} testID="eq-qr">
            <QRCode value={pass.qrToken} size={168} color={colors.ink} backgroundColor={colors.surface} />
          </View>
        ) : null}
      </Card>

      {waiting ? (
        <View style={styles.rowCenter}>
          <WaitingBadge testID="eq-return-waiting" />
          <Text variant="caption" color="muted" style={styles.flex}>
            {t('eq.returnQueued')}
          </Text>
        </View>
      ) : null}
      {failed ? (
        <Card tone="danger" testID="eq-return-failed">
          <Text variant="label" color="danger">
            {t('eq.returnFailed', { reason: failed.errorMessage ?? '' })}
          </Text>
          <View style={styles.rowCenter}>
            <Button label={t('common.retry')} size="medium" variant="soft" icon="refresh" style={styles.flex} onPress={() => void retryItem(failed.id)} testID="eq-return-retry" />
            <Button label={t('sync.discard')} size="medium" variant="line" style={styles.flex} onPress={() => void discardItem(failed.id)} testID="eq-return-discard" />
          </View>
        </Card>
      ) : null}
      {out && pass.endOfDayFlaggedAt ? <Banner tone="warning" icon="clock" text={t('eq.endOfDay')} testID="eq-end-of-day" /> : null}
      {pass.status === 'issue' && pass.note ? <Banner tone="danger" icon="warning" text={pass.note} testID="equipment-issue" /> : null}

      <Card>
        <InfoRow label={t('eq.row.driver')} value={pass.driverName} />
        <InfoRow label={t('eq.row.cnic')} testID="eq-cnic">
          <Text variant="bodyStrong" testID="eq-cnic-value">
            {revealed ?? pass.driverIdMasked}
          </Text>
          {canReveal ? (
            <Button
              label={revealed ? t('eq.hideId') : t('eq.revealId')}
              icon={revealed ? 'eyeOff' : 'eye'}
              variant="soft"
              size="medium"
              fullWidth={false}
              loading={reveal.isPending}
              onPress={revealed ? () => setRevealed(null) : doReveal}
              accessibilityHint={t('eq.revealHint')}
              testID="eq-reveal"
            />
          ) : null}
        </InfoRow>
        <InfoRow label={t('eq.row.phone')} value={pass.phone} />
        <InfoRow label={t('eq.row.crew')} value={crew} />
        <InfoRow label={t('eq.row.purpose')} value={pass.purpose} />
        <InfoRow label={t('eq.row.direction')} value={pass.direction === 'in' ? t('eq.dir.in') : t('eq.dir.out')} />
        <InfoRow label={t('eq.row.entered')} value={formatWhen(pass.createdAt)} />
        <InfoRow label={t('eq.row.issuedBy')} value={pass.createdByName} />
        <InfoRow label={t('eq.row.photos')} value={pass.entryPhotoKeys.length ? t('eq.photoCount', { count: pass.entryPhotoKeys.length }) : t('eq.noPhotos')} testID="eq-entry-photos" />
        {pass.closedAt ? <InfoRow label={t('eq.row.closed')} value={formatWhen(pass.closedAt)} /> : null}
        {pass.closedAt ? <InfoRow label={t('eq.row.returnPhoto')} value={pass.returnPhotoKey ? t('eq.photoCount', { count: 1 }) : t('eq.noPhotos')} /> : null}
      </Card>

      {pass.visitId ? (
        <Button
          label={t('eq.openVisit', { name: pass.visitName ?? '' })}
          variant="line"
          icon="user"
          onPress={() => router.push({ pathname: '/visit/[id]', params: { id: pass.visitId! } })}
          testID="eq-open-visit"
        />
      ) : null}

      <Card testID="eq-items">
        <View style={styles.itemsHead}>
          <Text variant="bodyStrong">{t('eq.itemsTitle', { count: pass.items.length })}</Text>
          <Text variant="micro" color="muted">
            {t('eq.listedCounted')}
          </Text>
        </View>
        {pass.items.map((it) => {
          const counted = it.qtyReturned;
          const tone = counted === null ? 'muted' : counted === it.qtyExpected ? 'success' : 'danger';
          return (
            <View key={it.id} style={styles.itemRow} testID={`eq-item-${it.id}`}>
              <Text variant="bodyStrong" style={styles.flex}>
                {it.name}
              </Text>
              <Text variant="bodyStrong" color="ink">
                {String(it.qtyExpected)}
              </Text>
              <Text variant="bodyStrong" color={tone} style={styles.counted}>
                {counted === null ? '–' : String(counted)}
              </Text>
            </View>
          );
        })}
      </Card>

      {pass.returns.length > 0 ? (
        <Card testID="eq-history">
          <Text variant="bodyStrong">{t('eq.history')}</Text>
          {pass.returns.map((r) => (
            <View key={r.at} style={styles.history}>
              <Text variant="caption" color="inkSoft">
                {t(r.partial ? 'eq.historyPartial' : 'eq.historyFinal', { time: formatWhen(r.at), name: r.byName })}
              </Text>
              {r.driverName ? (
                <Text variant="caption" color="muted">
                  {t('eq.historyDriver', { name: r.driverName })}
                </Text>
              ) : null}
            </View>
          ))}
        </Card>
      ) : null}

      {out && canVerify && !waiting ? (
        <Button label={t('eq.verifyReturn')} icon="check" onPress={() => router.push({ pathname: '/equipment/return/[id]', params: { id: pass.id } })} testID="eq-verify" />
      ) : null}
      {out ? (
        <Button
          label={t('eq.share')}
          variant="line"
          icon="share"
          onPress={() => void Share.share({ message: t('eq.shareText', { number: pass.number, plate: pass.plate, driver: pass.driverName }) })}
          testID="eq-share"
        />
      ) : (
        <>
          {canReopen ? <Button label={t('eq.reopen')} variant="soft" icon="refresh" onPress={() => setReopening(true)} testID="eq-reopen" /> : null}
          <Button label={t('eq.backToList')} variant="line" onPress={back} testID="eq-back-list" />
        </>
      )}

      <Sheet visible={reopening} onClose={() => setReopening(false)} title={t('eq.reopenTitle', { number: pass.number })}>
        <View style={styles.sheet}>
          <Text variant="bodySmall" color="muted">
            {t('eq.reopenBody')}
          </Text>
          <Input
            label={t('eq.reopenReason')}
            placeholder={t('eq.reopenPlaceholder')}
            value={reason}
            onChangeText={(x) => {
              setReason(x);
              setReasonError(false);
            }}
            error={reasonError ? t('eq.reopenErr') : undefined}
            testID="eq-reopen-reason"
          />
          <Button label={t('eq.reopen')} icon="refresh" loading={reopen.isPending} onPress={doReopen} testID="eq-reopen-confirm" />
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md },
  flex: { flex: 1 },
  hero: { gap: spacing.md },
  heroHead: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  qr: { alignSelf: 'center', padding: spacing.md, backgroundColor: colors.surface, borderRadius: radius.cardLarge },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  itemsHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.xs },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.xs },
  counted: { minWidth: 28, textAlign: 'right' },
  history: { gap: 2, paddingTop: spacing.xs },
  sheet: { gap: spacing.md },
});
