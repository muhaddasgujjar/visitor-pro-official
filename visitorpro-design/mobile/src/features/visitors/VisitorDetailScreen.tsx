import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { friendlyMessage } from '@/api';
import type { VisitDetail } from '@/api/schema';
import { Avatar, Banner, Button, Card, Icon, QueryView, Screen, Sheet, Text, useToast, type IconName } from '@/components/ui';
import { t } from '@/i18n';
import { can } from '@/lib/permissions';
import { useSecureScreen } from '@/lib/secureScreen';
import { discardItem, kindLabel, retryItem, useQueuedFor } from '@/offline/queue';
import { SyncBanner, WaitingBadge } from '@/offline/SyncBanner';
import { useRole } from '@/store/session';
import { colors, radius, spacing } from '@/theme';

import { EquipmentStatusPill } from '@/features/equipment/components';

import { StatusPill } from './components';
import { formatTime, formatWhen, timelineLabel } from './format';
import { useRevealId, useVisitDetail } from './queries';
import { useCheckInOutAction } from './useCheckInOutAction';
import { VisitorImages } from './VisitorImages';

const idTypeLabel = { cnic: 'visit.idType.cnic', passport: 'visit.idType.passport', licence: 'visit.idType.licence' } as const;

export function VisitorDetailScreen() {
  // Rule 2: this screen shows ID data.
  useSecureScreen();
  const { id } = useLocalSearchParams<{ id: string }>();
  const detail = useVisitDetail(id);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/visitors'));
  return (
    <Screen title={t('visit.title')} onBack={back} testID="visit-screen">
      <SyncBanner />
      <QueryView query={detail}>{(v) => <VisitBody visit={v} />}</QueryView>
    </Screen>
  );
}

function InfoRow({ icon, children }: { icon: IconName; children: React.ReactNode }) {
  return (
    <View style={styles.infoRow}>
      <Icon name={icon} size={20} color="muted" />
      <View style={styles.flex}>{children}</View>
    </View>
  );
}

function VisitBody({ visit }: { visit: VisitDetail }) {
  const role = useRole();
  const toast = useToast();
  const reveal = useRevealId(visit.id);
  const [revealed, setRevealed] = useState<string | null>(null);
  const [confirmOut, setConfirmOut] = useState(false);
  // Live or queued; one idempotency key per tap (rule 4).
  const action = useCheckInOutAction();
  const inside = visit.status === 'on_site' || visit.status === 'overstay';
  const canIssueEquipment = !!role && can(role, 'equipment.create');
  // A check-in or check-out saved offline for this visitor (rule 4).
  const queued = useQueuedFor(visit.id);
  const waiting = queued.find((i) => i.status === 'pending');
  const failed = queued.find((i) => i.status === 'failed');

  const run = async (kind: 'in' | 'out') => {
    await action.run(kind, { visitId: visit.id, orgId: visit.orgId, name: visit.visitor.name });
    setConfirmOut(false);
  };

  const doReveal = () =>
    reveal.mutate(undefined, {
      onSuccess: (r) => setRevealed(r.idNumber),
      onError: (e) => toast.show(friendlyMessage(e), 'warning'),
    });

  return (
    <View style={styles.body}>
      <View style={styles.hero}>
        <Avatar name={visit.visitor.name} size={84} />
        <Text variant="title" align="center" testID="visit-name">
          {visit.visitor.name}
        </Text>
        {visit.visitor.company ? (
          <Text variant="bodySmall" color="muted">
            {visit.visitor.company}
          </Text>
        ) : null}
        <StatusPill status={visit.status} />
      </View>

      <Card>
        <InfoRow icon="phone">
          <Text variant="body">{visit.visitor.phone}</Text>
        </InfoRow>
        <InfoRow icon="briefcase">
          <Text variant="body">{visit.purpose}</Text>
        </InfoRow>
        <InfoRow icon="user">
          <Text variant="body">{visit.hostName ? t('visit.visiting', { host: visit.hostName }) : t('visit.noHost')}</Text>
        </InfoRow>
        {visit.visitor.idType && visit.visitor.idNumberMasked ? (
          <InfoRow icon="idCard">
            <View style={styles.idLine}>
              <Text variant="body" testID="visit-id-number" style={styles.flex}>
                {t(idTypeLabel[visit.visitor.idType])} {revealed ?? visit.visitor.idNumberMasked}
              </Text>
              <View style={styles.tag}>
                <Icon name="lock" size={12} color="success" />
                <Text variant="micro" color="success">
                  {t('visit.encrypted')}
                </Text>
              </View>
            </View>
            {role && can(role, 'id.view') ? (
              <Button
                label={revealed ? t('visit.hideId') : t('visit.revealId')}
                icon={revealed ? 'eyeOff' : 'eye'}
                variant="line"
                size="medium"
                fullWidth={false}
                loading={reveal.isPending}
                onPress={revealed ? () => setRevealed(null) : doReveal}
                accessibilityHint={t('visit.revealHint')}
                style={styles.reveal}
                testID="visit-reveal"
              />
            ) : null}
          </InfoRow>
        ) : null}
        {visit.pass ? (
          <InfoRow icon="ticket">
            <Text variant="body">{t('visit.passNumber', { number: visit.pass.number })}</Text>
          </InfoRow>
        ) : null}
      </Card>

      <VisitorImages
        visitId={visit.id}
        name={visit.visitor.name}
        photoKey={visit.photoKey}
        idImageKey={visit.idImageKey}
        canViewId={!!role && can(role, 'id.view')}
      />

      {visit.openEquipment && inside ? (
        <Banner tone="warning" text={t('visit.equipmentOpen', { number: visit.openEquipment.number })} testID="visit-equipment-open" />
      ) : null}

      {visit.equipment.length > 0 || (inside && canIssueEquipment) ? (
        <Card testID="visit-equipment">
          <Text variant="headline" style={styles.cardTitle}>
            {t('visit.equipment')}
          </Text>
          {visit.equipment.map((e) => (
            <Pressable
              key={e.id}
              accessibilityRole="button"
              accessibilityLabel={t('visit.equipmentRow', { number: e.number })}
              onPress={() => router.push({ pathname: '/equipment/[id]', params: { id: e.id } })}
              style={styles.idLine}
              testID={`visit-equipment-${e.id}`}
            >
              <Icon name="truck" size={20} color="muted" />
              <Text variant="bodyStrong" style={styles.flex}>
                {e.number}
              </Text>
              <EquipmentStatusPill status={e.status} />
              <Icon name="chevronRight" size={18} color="muted" />
            </Pressable>
          ))}
          {inside && canIssueEquipment ? (
            <Button
              label={t('visit.addEquipment')}
              variant="soft"
              size="medium"
              icon="plus"
              onPress={() => router.push({ pathname: '/equipment/new', params: { visitId: visit.id, visitName: visit.visitor.name } })}
              testID="visit-add-equipment"
            />
          ) : null}
        </Card>
      ) : null}

      <Card>
        <Text variant="headline" style={styles.cardTitle}>
          {t('visit.timeline')}
        </Text>
        {visit.timeline.map((e, i) => (
          <View key={`${e.type}-${i}`} style={styles.event}>
            <View style={[styles.dot, i === visit.timeline.length - 1 && styles.dotLast]} />
            <View style={styles.flex}>
              <Text variant="body">{t(timelineLabel[e.type])}</Text>
              {e.byName ? (
                <Text variant="caption" color="muted">
                  {t('visit.timeline.by', { name: e.byName })}
                </Text>
              ) : null}
            </View>
            <View style={styles.eventTime}>
              <Text variant="caption" color="muted">
                {formatWhen(e.at)}
              </Text>
              {e.syncedAt ? (
                <Text variant="micro" color="muted">
                  {t('sync.syncedAt', { time: formatTime(e.syncedAt) })}
                </Text>
              ) : null}
            </View>
          </View>
        ))}
      </Card>

      {waiting ? (
        <Card tone="warning" testID="visit-waiting">
          <View style={styles.idLine}>
            <Text variant="bodySmall" style={styles.flex}>
              {t('sync.visitWaiting', { action: t(kindLabel[waiting.kind]), time: formatTime(waiting.localAt) })}
            </Text>
            <WaitingBadge />
          </View>
        </Card>
      ) : null}
      {failed ? (
        <Card tone="danger" testID="visit-sync-failed">
          <Text variant="bodyStrong" color="danger">
            {t('sync.visitFailed', { action: t(kindLabel[failed.kind]) })}
          </Text>
          <Text variant="bodySmall">{failed.errorMessage}</Text>
          <View style={styles.sheetButtons}>
            <Button label={t('common.retry')} variant="soft" size="medium" icon="refresh" style={styles.flex} onPress={() => void retryItem(failed.id)} testID="visit-sync-retry" />
            <Button label={t('sync.discard')} variant="line" size="medium" style={styles.flex} onPress={() => void discardItem(failed.id)} testID="visit-sync-discard" />
          </View>
        </Card>
      ) : null}
      {visit.status === 'expected' && queued.length === 0 ? (
        <Button label={t('visit.checkIn')} icon="check" loading={action.busy} onPress={() => void run('in')} testID="visit-check-in" />
      ) : null}
      {inside && queued.length === 0 ? (
        <Button label={t('visit.checkOut')} variant="danger" icon="logout" disabled={!!visit.openEquipment} onPress={() => setConfirmOut(true)} testID="visit-check-out" />
      ) : null}

      <Sheet visible={confirmOut} onClose={() => setConfirmOut(false)} title={t('visit.checkOutTitle', { name: visit.visitor.name })}>
        <Text variant="bodySmall" color="muted">
          {t('visit.checkOutBody', { time: formatTime(new Date().toISOString()) })}
        </Text>
        <View style={styles.sheetButtons}>
          <Button label={t('common.cancel')} variant="line" onPress={() => setConfirmOut(false)} style={styles.flex} />
          <Button
            label={t('visit.checkOut')}
            variant="danger"
            loading={action.busy}
            onPress={() => void run('out')}
            style={styles.flex}
            testID="visit-confirm-check-out"
          />
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  hero: { alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  infoRow: { flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border, alignItems: 'flex-start' },
  idLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.successSoft, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 },
  reveal: { alignSelf: 'flex-start', marginTop: spacing.sm },
  cardTitle: { marginBottom: spacing.sm },
  event: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  eventTime: { alignItems: 'flex-end' },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.borderStrong },
  dotLast: { backgroundColor: colors.primary },
  sheetButtons: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
});
