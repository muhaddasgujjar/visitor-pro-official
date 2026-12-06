import { CameraView, useCameraPermissions, type CameraType } from 'expo-camera';
import { useRef, useState } from 'react';
import { Image, Linking, StyleSheet, View } from 'react-native';

import type { UploadPurpose } from '@/api/schema';
import { Banner, Button, Icon, LoadingState, Text } from '@/components/ui';
import { t } from '@/i18n';
import { colors, radius, spacing } from '@/theme';

import { compressPhoto, keepPhoto } from '@/lib/photo';

type Props = {
  purpose: UploadPurpose;
  facing?: CameraType;
  /** Shown inside the frame, e.g. "Place the ID inside the frame". */
  hint: string;
  captured: { uri: string } | null;
  onCaptured: (photo: { uri: string } | null) => void;
  /** True when the organization's policy makes this photo a must: denied camera then stops registration. */
  required: boolean;
  /** Names the test IDs when two captures share a purpose (vehicle and load). Defaults to the purpose. */
  name?: string;
};

/**
 * Camera with the permission states: asking, denied (a clear screen with a settings button) and
 * granted. A captured photo is compressed to under 300 KB and kept in app storage until it is uploaded
 * with the registration (at once when online, or by the offline queue).
 */
export function PhotoCapture({ purpose, facing = 'back', hint, captured, onCaptured, required, name = purpose }: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  if (captured) {
    return (
      <View style={styles.wrap} testID={`capture-${name}-done`}>
        <Image source={{ uri: captured.uri }} style={styles.frame} accessibilityIgnoresInvertColors />
        <View style={styles.capturedRow}>
          <Icon name="check" size={18} color="success" />
          <Text variant="label" color="success" style={styles.flex}>
            {t('register.captured')}
          </Text>
          <Button label={t('register.retake')} variant="line" size="medium" fullWidth={false} onPress={() => onCaptured(null)} />
        </View>
      </View>
    );
  }

  if (!permission) return <LoadingState label={t('register.cameraStarting')} />;

  if (!permission.granted) {
    const denied = permission.status === 'denied';
    return (
      <View style={styles.denied} testID={denied ? 'camera-denied' : 'camera-ask'}>
        <View style={styles.iconWrap}>
          <Icon name={denied ? 'eyeOff' : 'scan'} size={28} color={denied ? 'danger' : 'primaryDark'} />
        </View>
        <Text variant="headline" align="center">
          {denied ? t('register.cameraDeniedTitle') : t('register.cameraAskTitle')}
        </Text>
        <Text variant="bodySmall" color="muted" align="center">
          {denied ? t('register.cameraDeniedBody') : t('register.cameraAskBody')}
        </Text>
        {denied ? (
          <>
            <Button label={t('register.openSettings')} icon="key" onPress={() => void Linking.openSettings()} testID="camera-settings" />
            {permission.canAskAgain ? <Button label={t('register.askAgain')} variant="line" onPress={() => void requestPermission()} /> : null}
            <Banner
              tone={required ? 'danger' : 'info'}
              text={required ? t('register.cameraRequired') : t('register.cameraOptional')}
              testID={required ? 'camera-blocked' : 'camera-optional'}
            />
          </>
        ) : (
          <Button label={t('register.allowCamera')} icon="scan" onPress={() => void requestPermission()} testID="camera-allow" />
        )}
      </View>
    );
  }

  const take = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const shot = await camera.current?.takePictureAsync({ quality: 0.8, skipProcessing: false });
      if (!shot) throw new Error('no picture');
      const small = await compressPhoto(shot.uri);
      onCaptured({ uri: await keepPhoto(small.uri) });
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.frame}>
        <CameraView ref={camera} style={StyleSheet.absoluteFill} facing={facing} testID={`camera-${name}`} />
        <View style={styles.hint} pointerEvents="none">
          <Text variant="micro" color="white">
            {hint}
          </Text>
        </View>
      </View>
      {failed ? <Banner tone="danger" text={t('register.captureFailed')} /> : null}
      <Button label={t('register.takePhoto')} icon="scan" variant="soft" loading={busy} onPress={() => void take()} testID={`capture-${name}`} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  frame: { height: 220, borderRadius: radius.cardLarge, overflow: 'hidden', backgroundColor: colors.ink },
  hint: { position: 'absolute', bottom: spacing.md, alignSelf: 'center', backgroundColor: colors.overlay, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6 },
  capturedRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  denied: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.lg },
  iconWrap: { width: 64, height: 64, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
});
