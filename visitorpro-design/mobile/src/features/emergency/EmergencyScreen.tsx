import { router, useCanGoBack } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { friendlyMessage } from '@/api/errors';
import type { EmergencySummary, RollCall } from '@/api/schema';
import { Banner, Button, Card, EmptyState, ErrorState, Icon, LoadingState, Screen, Sheet, Text, useToast } from '@/components/ui';
import { formatTime } from '@/features/visitors/format';
import { t } from '@/i18n';
import { useIsOffline } from '@/lib/network';
import { can } from '@/lib/permissions';
import { useQueuedMarks } from '@/offline/queue';
import { useRole, useSessionStore } from '@/store/session';
import { colors, radius, spacing } from '@/theme';

import { shareCsv } from './exportCsv';
import { useAlertSecurity, useEndEmergency, useRollCall } from './queries';
import { accountedFor, csvFileName, mergeRollCall, rollCallCsv, type RollCallRow } from './rollCall';
import { StartEmergencySheet } from './StartEmergencySheet';
import { useMarkSafe } from './useMarkSafe';

/** Emergency roll call (UC-12): everyone on site, Safe or Not yet, working from the last synced list offline. */
export function EmergencyScreen() {
  const canGoBack = useCanGoBack();
  const role = useRole();
  const query = useRollCall();
  const [summary, setSummary] = useState<EmergencySummary | null>(null);
  const [starting, setStarting] = useState(false);
  const back = canGoBack ? () => router.back() : () => router.replace('/home');

  let body;
  if (summary) body = <SummaryView summary={summary} />;
  else if (query.data === undefined) body = query.error ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : <LoadingState />;
  else if (query.data === null)
    body = (
      <EmptyState
        icon="shield"
        title={t('emergency.none')}
        body={t('emergency.noneBody')}
        action={role && can(role, 'emergency.start') ? <Button label={t('emergency.start')} variant="danger" icon="siren" fullWidth={false} onPress={() => setStarting(true)} testID="emergency-start" /> : null}
      />
    );
  else body = <ActiveView rollCall={query.data.rollCall} cached={query.data.cached} onEnded={setSummary} />;

  return (
    <Screen title={t('emergency.title')} onBack={back} testID="emergency-screen" offlineMessage={t('emergency.offlineStrip')}>
      {body}
      <StartEmergencySheet visible={starting} onClose={() => setStarting(false)} />
    </Screen>
  );
}

function ActiveView({ rollCall: rc, cached, onEnded }: { rollCall: RollCall; cached: boolean; onEnded: (s: EmergencySummary) => void }) {
  const role = useRole();
  const me = useSessionStore((s) => s.user?.name ?? '');
  const queued = useQueuedMarks(rc.eventId);
  const rows = mergeRollCall(rc, queued, me);
  const { accounted, total } = accountedFor(rows);
  const markSafe = useMarkSafe();
  const alertSecurity = useAlertSecurity();
  const toast = useToast();
  const offline = useIsOffline();
  const [ending, setEnding] = useState(false);
  const canMark = !!role && can(role, 'emergency.mark');
  const share = total ? accounted / total : 1;

  const toggle = async (r: RollCallRow) => {
    const outcome = await markSafe({ eventId: rc.eventId, visitId: r.visitId, name: r.name, safe: !r.safe });
    if (outcome === 'queued') toast.show(t('emergency.markQueued', { name: r.name }));
  };

  const exportList = () =>
    shareCsv(csvFileName(rc.startedAt), rollCallCsv(rows), t('emergency.exportTitle')).catch((e: unknown) => toast.show(friendlyMessage(e), 'warning'));

  return (
    <>
      <View style={styles.hero} testID="emergency-hero">
        <View style={styles.heroTop}>
          <Icon name="siren" color="white" />
          <Text variant="label" color="white" style={styles.flex}>
            {t('emergency.mode', { time: formatTime(rc.startedAt) })}
          </Text>
        </View>
        <Text variant="title" color="white" testID="emergency-count">
          {t('emergency.accounted', { accounted, total })}
        </Text>
        <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: total, now: accounted }}>
          <View style={[styles.fill, { width: `${Math.round(share * 100)}%` }]} />
        </View>
        <Text variant="micro" color="white" style={styles.sub}>
          {t('emergency.startedBy', { name: rc.startedByName })}
        </Text>
      </View>

      {cached ? (
        <Banner tone="warning" icon="wifiOff" text={t('emergency.cached', { time: formatTime(rc.syncedAt) })} testID="emergency-synced" />
      ) : (
        <Text variant="caption" color="muted" testID="emergency-synced">
          {t('emergency.synced', { time: formatTime(rc.syncedAt) })}
        </Text>
      )}

      {rows.length === 0 ? (
        <Card>
          <EmptyState icon="users" title={t('emergency.nobody')} body={t('emergency.nobodyBody')} />
        </Card>
      ) : (
        <View style={styles.list} testID="roll-call">
          {rows.map((r) => (
            <PersonRow key={r.visitId} row={r} canMark={canMark} onToggle={() => void toggle(r)} />
          ))}
        </View>
      )}

      <View style={styles.buttons}>
        <Button label={t('emergency.export')} variant="line" icon="share" size="medium" style={styles.flex} onPress={() => void exportList()} testID="emergency-export" />
        {canMark ? (
          <Button
            label={t('emergency.alertSecurity')}
            variant="danger"
            icon="bell"
            size="medium"
            style={styles.flex}
            loading={alertSecurity.isPending}
            onPress={() =>
              offline
                ? toast.show(t('emergency.alertOffline'), 'warning')
                : alertSecurity.mutate(undefined, {
                    onSuccess: () => toast.show(t('emergency.securityAlerted'), 'success'),
                    onError: (e) => toast.show(friendlyMessage(e), 'warning'),
                  })
            }
            testID="emergency-alert-security"
          />
        ) : null}
      </View>
      {role && can(role, 'emergency.end') ? <Button label={t('emergency.end')} variant="line" icon="check" onPress={() => setEnding(true)} testID="emergency-end" /> : null}
      <EndSheet visible={ending} accounted={accounted} total={total} onClose={() => setEnding(false)} onEnded={onEnded} />
    </>
  );
}

function PersonRow({ row: r, canMark, onToggle }: { row: RollCallRow; canMark: boolean; onToggle: () => void }) {
  return (
    <View style={styles.row} testID={`roll-${r.visitId}`}>
      <View style={styles.flex}>
        <Text variant="bodyStrong">{r.name}</Text>
        <Text variant="caption" color="muted" numberOfLines={1}>
          {[r.company, r.hostName ? t('requests.host', { name: r.hostName }) : null].filter(Boolean).join(' · ')}
        </Text>
        {r.safe && r.markedByName ? (
          <Text variant="micro" color="success" testID={`roll-marked-${r.visitId}`}>
            {t('emergency.markedBy', { name: r.markedByName, time: formatTime(r.markedAt) })}
          </Text>
        ) : null}
        {r.pending ? (
          <View style={styles.waiting} testID={`roll-waiting-${r.visitId}`}>
            <Icon name="clock" size={12} color="warning" />
            <Text variant="micro" color="warning">
              {t('sync.waiting')}
            </Text>
          </View>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t(r.safe ? 'emergency.markNotYet' : 'emergency.markSafe', { name: r.name })}
        accessibilityState={{ checked: r.safe, disabled: !canMark }}
        disabled={!canMark}
        onPress={onToggle}
        style={({ pressed }) => [styles.pill, r.safe ? styles.safe : styles.notYet, pressed && styles.pressed]}
        testID={`roll-toggle-${r.visitId}`}
      >
        <Icon name={r.safe ? 'check' : 'clock'} size={16} color={r.safe ? 'success' : 'danger'} />
        <Text variant="label" color={r.safe ? 'success' : 'danger'}>
          {r.safe ? t('emergency.safe') : t('emergency.notYet')}
        </Text>
      </Pressable>
    </View>
  );
}

function EndSheet({ visible, accounted, total, onClose, onEnded }: { visible: boolean; accounted: number; total: number; onClose: () => void; onEnded: (s: EmergencySummary) => void }) {
  const end = useEndEmergency();
  const offline = useIsOffline();
  const toast = useToast();
  return (
    <Sheet visible={visible} onClose={onClose} title={t('emergency.endTitle')}>
      <View style={styles.gap} testID="emergency-end-sheet">
        <Text variant="bodySmall" color="muted">
          {accounted < total ? t('emergency.endBodyMissing', { missing: total - accounted }) : t('emergency.endBody')}
        </Text>
        {offline ? <Banner tone="warning" icon="wifiOff" text={t('emergency.endOffline')} /> : null}
        <Button
          label={t('emergency.endConfirm')}
          variant="danger"
          disabled={offline}
          loading={end.isPending}
          onPress={() =>
            end.mutate(undefined, {
              onSuccess: (s) => {
                onClose();
                onEnded(s);
              },
              onError: (e) => toast.show(friendlyMessage(e), 'warning'),
            })
          }
          testID="emergency-end-confirm"
        />
        <Button label={t('common.cancel')} variant="line" onPress={onClose} />
      </View>
    </Sheet>
  );
}

function SummaryView({ summary: s }: { summary: EmergencySummary }) {
  const toast = useToast();
  const rows = s.entries.map((e) => ({ ...e, pending: false }));
  return (
    <View style={styles.gap} testID="emergency-summary">
      <Card tone={s.notAccounted.length ? 'warning' : 'default'}>
        <View style={styles.gap}>
          <Text variant="title">{t('emergency.endedTitle')}</Text>
          <Text variant="headline" testID="summary-count">
            {t('emergency.accounted', { accounted: s.accounted, total: s.total })}
          </Text>
          <Text variant="caption" color="muted">
            {t('emergency.endedLine', { name: s.endedByName, time: formatTime(s.endedAt), minutes: s.durationMinutes })}
          </Text>
        </View>
      </Card>
      {s.notAccounted.length ? (
        <>
          <Text variant="label" color="muted">
            {t('emergency.notAccounted', { count: s.notAccounted.length })}
          </Text>
          <Card testID="summary-missing">
            {s.notAccounted.map((e) => (
              <Text key={e.visitId} variant="bodyStrong" style={styles.missing}>
                {e.name}
              </Text>
            ))}
          </Card>
        </>
      ) : (
        <Banner tone="success" icon="check" text={t('emergency.allAccounted')} />
      )}
      <Button
        label={t('emergency.export')}
        variant="line"
        icon="share"
        onPress={() => void shareCsv(csvFileName(s.startedAt), rollCallCsv(rows), t('emergency.exportTitle')).catch((e: unknown) => toast.show(friendlyMessage(e), 'warning'))}
        testID="summary-export"
      />
      <Button label={t('common.done')} onPress={() => router.replace('/home')} testID="summary-done" />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: spacing.md },
  hero: { backgroundColor: colors.danger, borderRadius: radius.cardLarge, padding: spacing.xl, gap: spacing.sm },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  track: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.3)', overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.white },
  sub: { opacity: 0.9 },
  list: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.cardLarge, padding: spacing.lg },
  pill: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, borderRadius: radius.pill, paddingHorizontal: spacing.md, minHeight: 44 },
  safe: { backgroundColor: colors.successSoft },
  notYet: { backgroundColor: colors.dangerSoft },
  pressed: { opacity: 0.8 },
  waiting: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', backgroundColor: colors.warningSoft, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2, marginTop: 2 },
  buttons: { flexDirection: 'row', gap: spacing.sm },
  missing: { paddingVertical: spacing.xs },
});
