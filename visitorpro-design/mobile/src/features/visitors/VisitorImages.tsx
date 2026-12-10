/**
 * The visitor's photo and ID image, as evidence after an incident. Both live in private storage; the
 * app only ever gets a URL signed for 60 seconds. The photo loads with the screen. The ID image stays
 * hidden until someone allowed to see IDs taps for it, and that view is audited (rules 1 and 2).
 */
import { useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { friendlyMessage } from '@/api';
import { Card, Icon, Text, useToast } from '@/components/ui';
import { t } from '@/i18n';
import { colors, radius, spacing } from '@/theme';

import { useIdImage, useVisitorPhoto } from './queries';

type Props = { visitId: string; name: string; photoKey: string | null; idImageKey: string | null; canViewId: boolean };

export function VisitorImages({ visitId, name, photoKey, idImageKey, canViewId }: Props) {
  const toast = useToast();
  const photo = useVisitorPhoto(photoKey);
  const idImage = useIdImage(visitId, idImageKey);
  const [open, setOpen] = useState<{ uri: string; title: string } | null>(null);

  if (!photoKey && !idImageKey) return null;

  const showId = () =>
    idImage.mutate(undefined, {
      onSuccess: (r) => setOpen({ uri: r.url, title: t('visit.images.idTitle', { name }) }),
      onError: (e) => toast.show(friendlyMessage(e), 'warning'),
    });

  return (
    <Card testID="visit-images">
      <Text variant="headline" style={styles.title}>
        {t('visit.images.title')}
      </Text>
      <View style={styles.row}>
        {photoKey ? (
          <Pressable
            accessibilityRole="imagebutton"
            accessibilityLabel={t('visit.images.photoOpen', { name })}
            disabled={!photo.data}
            onPress={() => photo.data && setOpen({ uri: photo.data.url, title: name })}
            style={styles.tile}
            testID="visit-photo"
          >
            {photo.data ? (
              <Image source={{ uri: photo.data.url, cache: 'reload' }} style={styles.fill} resizeMode="cover" accessibilityIgnoresInvertColors />
            ) : photo.isError ? (
              <Text variant="caption" color="muted" align="center">
                {t('visit.images.photoGone')}
              </Text>
            ) : (
              <ActivityIndicator color={colors.primary} />
            )}
            <View style={styles.label}>
              <Text variant="micro" color="white">
                {t('visit.images.photo')}
              </Text>
            </View>
          </Pressable>
        ) : null}
        {idImageKey ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('visit.images.idShow')}
            accessibilityHint={t('visit.revealHint')}
            disabled={!canViewId || idImage.isPending}
            onPress={showId}
            style={[styles.tile, styles.idTile]}
            testID="visit-id-image"
          >
            {idImage.isPending ? (
              <ActivityIndicator color={colors.primary} />
            ) : (
              <>
                <Icon name={canViewId ? 'idCard' : 'lock'} size={28} color="primary" />
                <Text variant="bodyStrong" color="primary" align="center">
                  {canViewId ? t('visit.images.idShow') : t('visit.images.idLocked')}
                </Text>
                <Text variant="micro" color="muted" align="center">
                  {t('visit.images.idAudited')}
                </Text>
              </>
            )}
          </Pressable>
        ) : null}
      </View>
      <ImageViewer image={open} onClose={() => setOpen(null)} />
    </Card>
  );
}

function ImageViewer({ image, onClose }: { image: { uri: string; title: string } | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={!!image} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.viewer, { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing.lg }]}>
        <View style={styles.viewerBar}>
          <Text variant="headline" color="white" numberOfLines={1} style={styles.flex}>
            {image?.title}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={onClose} style={styles.close} testID="image-viewer-close">
            <Icon name="close" size={22} color="white" />
          </Pressable>
        </View>
        {image ? <Image source={{ uri: image.uri, cache: 'reload' }} style={styles.flex} resizeMode="contain" accessibilityIgnoresInvertColors /> : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  title: { marginBottom: spacing.md },
  row: { flexDirection: 'row', gap: spacing.md },
  tile: {
    flex: 1,
    aspectRatio: 0.82,
    borderRadius: radius.input,
    overflow: 'hidden',
    backgroundColor: colors.surfaceTint,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    padding: spacing.sm,
  },
  idTile: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.borderStrong },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  label: { position: 'absolute', left: 8, bottom: 8, backgroundColor: 'rgba(15,27,61,0.7)', borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 },
  flex: { flex: 1 },
  viewer: { flex: 1, backgroundColor: '#05080F', paddingHorizontal: spacing.lg, gap: spacing.md },
  viewerBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)' },
});
