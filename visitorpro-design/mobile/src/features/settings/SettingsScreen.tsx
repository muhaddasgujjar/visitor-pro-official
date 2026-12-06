import { router, useCanGoBack } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { friendlyMessage } from '@/api/errors';
import type { RetentionDays, Settings } from '@/api/schema';
import { Button, Card, Chip, Icon, NotAllowedState, QueryView, Screen, Sheet, Text, Toggle, useToast } from '@/components/ui';
import { useOrgSettings } from '@/features/visitors/queries';
import { t, type TranslationKey } from '@/i18n';
import { useIsOffline } from '@/lib/network';
import { can } from '@/lib/permissions';
import { useRole } from '@/store/session';
import { spacing } from '@/theme';

import { useUpdateSettings } from './queries';

type Flag = 'requireIdScan' | 'requirePhoto' | 'hostApproval' | 'consent' | 'overstayAlerts' | 'watchlistScreening';
/** The six canvas switches (CFG), in the canvas order. */
const FLAGS: { key: Flag; label: TranslationKey; sub: TranslationKey }[] = [
  { key: 'requireIdScan', label: 'settings.requireIdScan', sub: 'settings.requireIdScanSub' },
  { key: 'requirePhoto', label: 'settings.requirePhoto', sub: 'settings.requirePhotoSub' },
  { key: 'hostApproval', label: 'settings.hostApproval', sub: 'settings.hostApprovalSub' },
  { key: 'consent', label: 'settings.consent', sub: 'settings.consentSub' },
  { key: 'overstayAlerts', label: 'settings.overstayAlerts', sub: 'settings.overstayAlertsSub' },
  { key: 'watchlistScreening', label: 'settings.watchlistScreening', sub: 'settings.watchlistScreeningSub' },
];
export const RETENTION: readonly RetentionDays[] = [30, 90, 180, 365];

/** Workspace settings (admin, FR-23): check-in policies and how long ID images are kept. */
export function SettingsScreen() {
  const canGoBack = useCanGoBack();
  const role = useRole();
  const allowed = !!role && can(role, 'org.manage');
  const settings = useOrgSettings();
  return (
    <Screen title={t('settings.title')} onBack={canGoBack ? () => router.back() : () => router.replace('/home')} offlineMessage={t('settings.offline')} testID="settings-screen">
      {!allowed ? <NotAllowedState /> : <QueryView query={settings}>{(s) => <SettingsBody settings={s} />}</QueryView>}
    </Screen>
  );
}

function SettingsBody({ settings }: { settings: Settings }) {
  const update = useUpdateSettings();
  const toast = useToast();
  const offline = useIsOffline();
  const [shorter, setShorter] = useState<RetentionDays | null>(null);

  const save = (patch: Partial<Settings>, done: string) =>
    update.mutate(patch, { onSuccess: () => toast.show(done, 'success'), onError: (e) => toast.show(friendlyMessage(e), 'warning') });
  const setFlag = (key: Flag, label: TranslationKey, on: boolean) => save({ [key]: on }, t(on ? 'settings.turnedOn' : 'settings.turnedOff', { name: t(label) }));
  const pickRetention = (days: RetentionDays) => {
    if (days === settings.retentionDays) return;
    // A shorter period deletes older ID images at the next nightly run: confirm first.
    if (days < settings.retentionDays) setShorter(days);
    else save({ retentionDays: days }, t('settings.retentionSaved', { days }));
  };

  return (
    <>
      <Card testID="settings-flags">
        {FLAGS.map((f) => (
          <Toggle key={f.key} value={settings[f.key]} label={t(f.label)} description={t(f.sub)} disabled={offline || update.isPending} onValueChange={(on) => setFlag(f.key, f.label, on)} />
        ))}
      </Card>
      <Card testID="settings-retention">
        <Text variant="bodyStrong">{t('settings.retention')}</Text>
        <View style={styles.chips}>
          {RETENTION.map((d) => (
            <View key={d} style={styles.flex}>
              <Chip label={t('settings.days', { days: d })} selected={settings.retentionDays === d} onPress={() => (offline ? toast.show(t('settings.offline'), 'warning') : pickRetention(d))} />
            </View>
          ))}
        </View>
        <View style={styles.note}>
          <Icon name="lock" size={16} color="muted" />
          <Text variant="caption" color="muted" style={styles.flex}>
            {t('settings.retentionNote')}
          </Text>
        </View>
      </Card>
      <Sheet visible={shorter !== null} onClose={() => setShorter(null)} title={t('settings.shorterTitle', { days: shorter ?? 0 })}>
        <View style={styles.sheet} testID="settings-shorter">
          <Text variant="bodySmall" color="inkSoft">
            {t('settings.shorterBody', { days: shorter ?? 0 })}
          </Text>
          <View style={styles.buttons}>
            <View style={styles.flex}>
              <Button label={t('common.cancel')} variant="line" onPress={() => setShorter(null)} />
            </View>
            <View style={styles.flex}>
              <Button
                label={t('settings.shorterConfirm')}
                variant="danger"
                loading={update.isPending}
                onPress={() => {
                  const days = shorter!;
                  setShorter(null);
                  save({ retentionDays: days }, t('settings.retentionSaved', { days }));
                }}
                testID="settings-shorter-confirm"
              />
            </View>
          </View>
        </View>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  chips: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  note: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start', marginTop: spacing.md },
  sheet: { gap: spacing.md },
  buttons: { flexDirection: 'row', gap: spacing.sm },
});
