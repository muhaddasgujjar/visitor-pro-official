import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { friendlyMessage } from '@/api';
import { Button, IconButton, Input, Sheet, Text, useToast } from '@/components/ui';
import { t } from '@/i18n';
import { useIsOffline } from '@/lib/network';
import { readGateList, refreshGateList, useGateStore } from '@/offline/gateList';
import { useQueueStore } from '@/offline/queue';
import { useActiveOrg, useSessionStore } from '@/store/session';
import { colors, radius, spacing } from '@/theme';

import { lookupPass, queuedByVisit, type ScanInputKind, type ScanView } from './lookup';
import { ScanResultView } from './ScanResultView';

/** FR-12 and UC-07: scan a gate pass with the camera, or type its code, then confirm. */
export function ScanScreen() {
  const offline = useIsOffline();
  const org = useActiveOrg();
  const toast = useToast();
  const userId = useSessionStore((s) => s.user?.id ?? null);
  const queueItems = useQueueStore((s) => s.items);
  const [view, setView] = useState<ScanView | null>(null);
  const [looking, setLooking] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  // The camera reports the same code many times a second: one lookup at a time.
  const busy = useRef(false);

  // Load the gate list saved on the phone (after a restart it is only in SQLite); online, refresh it
  // so offline scans stay current (PRD section 10).
  useEffect(() => {
    if (!org) return;
    void readGateList().catch(() => undefined);
    if (!offline) void refreshGateList().catch(() => undefined);
  }, [offline, org]);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/home'));

  const lookup = async (input: ScanInputKind) => {
    if (busy.current || !org) return;
    busy.current = true;
    setLooking(true);
    try {
      setView(await lookupPass(input, { offline, orgId: org.id, siteId: org.siteId, queued: queuedByVisit(queueItems, userId) }));
      setManualOpen(false);
    } catch (e) {
      toast.show(friendlyMessage(e), 'warning');
      busy.current = false;
    } finally {
      setLooking(false);
    }
  };

  const scanAgain = () => {
    setView(null);
    busy.current = false;
  };

  if (view) return <ScanResultView view={view} onScanAgain={scanAgain} onClose={close} />;

  return (
    <View style={styles.screen} testID="scan-screen">
      <ScanHeader onClose={close} />
      <Viewfinder onScanned={(r) => void lookup({ token: r.data })} paused={looking || manualOpen} />
      <ScanFooter offline={offline} looking={looking} onManual={() => setManualOpen(true)} />
      <ManualEntrySheet visible={manualOpen} offline={offline} looking={looking} onClose={() => setManualOpen(false)} onSubmit={(code) => void lookup({ code })} />
    </View>
  );
}

function ScanHeader({ onClose }: { onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + spacing.md }]}>
      <IconButton icon="close" label={t('common.close')} onPress={onClose} tone="dark" />
      <Text variant="headline" color="white" align="center" accessibilityRole="header" style={styles.title}>
        {t('scan.title')}
      </Text>
      <View style={styles.side} />
    </View>
  );
}

/** The camera, or why it cannot run. Manual entry stays available either way. */
function Viewfinder({ onScanned, paused }: { onScanned: (r: BarcodeScanningResult) => void; paused: boolean }) {
  const [permission, request] = useCameraPermissions();
  if (!permission) return <View style={styles.finderArea} />;
  if (!permission.granted) {
    return (
      <View style={[styles.finderArea, styles.permission]} testID="scan-camera-blocked">
        <Text variant="bodyStrong" color="white" align="center">
          {t('scan.cameraNeeded')}
        </Text>
        <Text variant="bodySmall" color="white" align="center" style={styles.dim}>
          {t('scan.cameraNeededBody')}
        </Text>
        {permission.canAskAgain ? (
          <Button label={t('scan.allowCamera')} variant="soft" onPress={() => void request()} testID="scan-allow-camera" />
        ) : (
          <Button label={t('scan.openSettings')} variant="soft" onPress={() => void Linking.openSettings()} testID="scan-open-settings" />
        )}
      </View>
    );
  }
  return (
    <View style={styles.finderArea}>
      <View style={styles.frame} accessible accessibilityLabel={t('scan.frameLabel')}>
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={paused ? undefined : onScanned}
          testID="scan-camera"
        />
        <View style={[styles.corner, styles.tl]} />
        <View style={[styles.corner, styles.tr]} />
        <View style={[styles.corner, styles.bl]} />
        <View style={[styles.corner, styles.br]} />
        <View style={styles.line} />
      </View>
    </View>
  );
}

function ScanFooter({ offline, looking, onManual }: { offline: boolean; looking: boolean; onManual: () => void }) {
  const insets = useSafeAreaInsets();
  const listAt = useGateListTime();
  return (
    <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.xl }]}>
      {looking ? <ActivityIndicator color={colors.white} accessibilityLabel={t('scan.checking')} /> : null}
      <Text variant="bodySmall" color="white" align="center" style={styles.dim}>
        {t('scan.hint')}
      </Text>
      {offline ? (
        <Text variant="caption" color="white" align="center" style={styles.offline} testID="scan-offline">
          {listAt ? t('scan.offlineWithList', { time: listAt }) : t('scan.offlineNoList')}
        </Text>
      ) : null}
      <Button label={t('scan.manual')} variant="line" onPress={onManual} testID="scan-manual" />
    </View>
  );
}

/** When the saved gate list for this member and organization was made, as a time of day. */
function useGateListTime(): string | null {
  const lists = useGateStore((s) => s.lists);
  const userId = useSessionStore((s) => s.user?.id);
  const orgId = useSessionStore((s) => s.orgId);
  const list = userId && orgId ? lists[`${userId}:${orgId}`] : undefined;
  return list ? new Date(list.generatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : null;
}

function ManualEntrySheet({ visible, offline, looking, onClose, onSubmit }: { visible: boolean; offline: boolean; looking: boolean; onClose: () => void; onSubmit: (code: string) => void }) {
  const [code, setCode] = useState('');
  const ready = code.trim().length >= 4;
  return (
    <Sheet visible={visible} onClose={onClose} title={t('scan.manualTitle')}>
      <Input
        label={t('scan.codeLabel')}
        hint={offline ? t('scan.codeOfflineHint') : t('scan.codeHint')}
        value={code}
        onChangeText={setCode}
        autoCapitalize="characters"
        autoCorrect={false}
        returnKeyType="search"
        onSubmitEditing={() => ready && onSubmit(code)}
        testID="scan-code"
      />
      <Text variant="caption" color="muted" style={styles.sheetHint}>
        {offline ? t('scan.codeOfflineHint') : t('scan.codeHint')}
      </Text>
      <Button label={t('scan.lookUp')} disabled={!ready} loading={looking} onPress={() => onSubmit(code)} testID="scan-code-submit" />
    </Sheet>
  );
}

const CORNER = 34;
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ink },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.screen, gap: spacing.md },
  title: { flex: 1 },
  side: { width: 44 },
  finderArea: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.screen },
  permission: { gap: spacing.md },
  frame: { width: 276, height: 276, borderRadius: radius.card, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.06)', justifyContent: 'center' },
  corner: { position: 'absolute', width: CORNER, height: CORNER, borderColor: colors.successBright },
  tl: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 18 },
  tr: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 18 },
  bl: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 18 },
  br: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 18 },
  line: { height: 3, marginHorizontal: 18, borderRadius: 2, backgroundColor: colors.successBright, opacity: 0.9 },
  footer: { paddingHorizontal: spacing.screen, gap: spacing.md },
  dim: { opacity: 0.8 },
  offline: { opacity: 0.9, backgroundColor: 'rgba(255,184,77,0.18)', borderRadius: radius.chipRect, padding: spacing.sm },
  sheetHint: { marginVertical: spacing.md },
});
