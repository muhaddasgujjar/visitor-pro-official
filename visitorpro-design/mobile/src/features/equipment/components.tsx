import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import type { EquipmentStatus, PhotoPolicy } from '@/api/schema';
import { Icon, Text } from '@/components/ui';
import { PhotoCapture } from '@/features/visitors/register/PhotoCapture';
import { t, type TranslationKey } from '@/i18n';
import { colors, radius, spacing, touchTarget, type ColorName } from '@/theme';

import { photoNeed, type EntryPhotos } from './rules';

export const statusTone: Record<EquipmentStatus, { label: TranslationKey; bg: ColorName; fg: ColorName }> = {
  out_on_site: { label: 'equipment.status.out', bg: 'warningSoft', fg: 'warning' },
  verified: { label: 'equipment.status.verified', bg: 'successSoft', fg: 'success' },
  issue: { label: 'equipment.status.issue', bg: 'dangerSoft', fg: 'danger' },
};

export function EquipmentStatusPill({ status }: { status: EquipmentStatus }) {
  const tone = statusTone[status];
  return (
    <View style={[styles.pill, { backgroundColor: colors[tone.bg] }]} testID={`eq-status-${status}`}>
      <Text variant="micro" color={tone.fg}>
        {t(tone.label)}
      </Text>
    </View>
  );
}

export function SectionLabel({ children }: { children: string }) {
  return (
    <Text variant="micro" color="muted" style={styles.section} accessibilityRole="header">
      {children}
    </Text>
  );
}

/** Minus, value, plus: 44pt buttons; a button at its limit is disabled. */
export function Stepper({
  value,
  onChange,
  min,
  max,
  lessLabel,
  moreLabel,
  testID,
}: {
  value: number;
  onChange: (next: number) => void;
  min: number;
  max: number;
  lessLabel: string;
  moreLabel: string;
  testID?: string;
}) {
  return (
    <View style={styles.stepper} testID={testID}>
      <StepButton icon="minus" label={lessLabel} disabled={value <= min} onPress={() => onChange(Math.max(min, value - 1))} testID={testID ? `${testID}-minus` : undefined} />
      <Text variant="headline" style={styles.value} accessibilityLiveRegion="polite" testID={testID ? `${testID}-value` : undefined}>
        {String(value)}
      </Text>
      <StepButton icon="plus" label={moreLabel} disabled={value >= max} onPress={() => onChange(Math.min(max, value + 1))} testID={testID ? `${testID}-plus` : undefined} />
    </View>
  );
}

function StepButton({ icon, label, disabled, onPress, testID }: { icon: 'minus' | 'plus'; label: string; disabled: boolean; onPress: () => void; testID?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.stepButton, disabled && styles.disabled, pressed && styles.pressed]}
      testID={testID}
    >
      <Icon name={icon} size={18} color={disabled ? 'muted' : 'ink'} />
    </Pressable>
  );
}

export function InfoRow({ label, value, valueColor = 'ink', children, testID }: { label: string; value?: string; valueColor?: ColorName; children?: React.ReactNode; testID?: string }) {
  return (
    <View style={styles.infoRow} testID={testID}>
      <Text variant="bodySmall" color="muted">
        {label}
      </Text>
      <View style={styles.infoValue}>
        {value !== undefined ? (
          <Text variant="bodyStrong" color={valueColor} align="right">
            {value}
          </Text>
        ) : null}
        {children}
      </View>
    </View>
  );
}

export function PolicyTag({ policy }: { policy: PhotoPolicy }) {
  if (policy === 'off') return null;
  const required = policy === 'required';
  return (
    <View style={[styles.pill, { backgroundColor: required ? colors.dangerSoft : colors.neutralSoft }]} testID={`photo-tag-${policy}`}>
      <Text variant="micro" color={required ? 'danger' : 'inkSoft'}>
        {required ? t('eq.photoRequired') : t('eq.photoOptional')}
      </Text>
    </View>
  );
}

type Slot = { key: keyof EntryPhotos; label: TranslationKey; hint: TranslationKey };
const ENTRY_SLOTS: Slot[] = [
  { key: 'vehicle', label: 'eq.photoVehicle', hint: 'eq.photoHintVehicle' },
  { key: 'load', label: 'eq.photoLoad', hint: 'eq.photoHintLoad' },
];

/**
 * Entry photos per policy: hidden when Off; two tiles (vehicle and plate, load) that open the camera.
 * Photos are compressed under 300 KB and kept on the phone until the pass syncs.
 */
export function EntryPhotoTiles({ policy, photos, onChange }: { policy: PhotoPolicy; photos: EntryPhotos; onChange: (next: EntryPhotos) => void }) {
  const [active, setActive] = useState<keyof EntryPhotos | null>(null);
  if (photoNeed(policy) === 'hidden') return null;
  const slot = ENTRY_SLOTS.find((s) => s.key === active);
  return (
    <View style={styles.photos} testID="entry-photos">
      <View style={styles.tiles}>
        {ENTRY_SLOTS.map((s) => (
          <PhotoTile key={s.key} label={t(s.label)} uri={photos[s.key]} active={active === s.key} onPress={() => setActive(active === s.key ? null : s.key)} testID={`photo-tile-${s.key}`} />
        ))}
      </View>
      {slot ? (
        <PhotoCapture
          purpose="equipment_entry"
          name={`eq-${slot.key}`}
          hint={t(slot.hint)}
          captured={photos[slot.key] ? { uri: photos[slot.key]! } : null}
          onCaptured={(p) => {
            onChange({ ...photos, [slot.key]: p?.uri ?? null });
            if (p) setActive(null);
          }}
          required={policy === 'required'}
        />
      ) : null}
    </View>
  );
}

export function PhotoTile({ label, uri, active, onPress, testID }: { label: string; uri: string | null; active: boolean; onPress: () => void; testID?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      accessibilityValue={{ text: uri ? t('eq.photoTaken') : t('eq.takePhoto') }}
      onPress={onPress}
      style={[styles.tile, active && styles.tileActive, !!uri && styles.tileDone]}
      testID={testID}
    >
      {uri ? <Image source={{ uri }} style={styles.thumb} accessibilityIgnoresInvertColors /> : <Icon name="scan" size={22} color="primaryDark" />}
      <Text variant="micro" color={uri ? 'success' : 'inkSoft'} align="center">
        {label}
      </Text>
      {uri ? <Icon name="check" size={14} color="success" /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start' },
  section: { letterSpacing: 0.4, marginTop: spacing.sm, textTransform: 'uppercase' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stepButton: { width: touchTarget, height: touchTarget, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.8 },
  value: { minWidth: 36, textAlign: 'center' },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs, minHeight: 32 },
  infoValue: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  photos: { gap: spacing.md },
  tiles: { flexDirection: 'row', gap: spacing.sm },
  tile: { flex: 1, minHeight: 96, borderRadius: radius.cardLarge, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center', gap: spacing.xs, padding: spacing.sm, backgroundColor: colors.surface },
  tileActive: { borderColor: colors.primary, borderStyle: 'solid' },
  tileDone: { borderStyle: 'solid', borderColor: colors.success },
  thumb: { width: 48, height: 48, borderRadius: 10 },
});
