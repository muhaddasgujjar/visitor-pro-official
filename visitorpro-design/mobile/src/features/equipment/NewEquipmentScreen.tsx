import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { ApiError, newIdempotencyKey } from '@/api';
import { friendlyMessage } from '@/api/errors';
import type { EquipmentDirection } from '@/api/schema';
import { Banner, Button, Card, Chip, Icon, IconButton, Input, NotAllowedState, Screen, Text, useToast } from '@/components/ui';
import { useOrgPlaybook } from '@/features/playbooks/useOrgPlaybook';
import { useOrgSettings } from '@/features/visitors/queries';
import { t, type TranslationKey } from '@/i18n';
import { useIsOffline } from '@/lib/network';
import { can } from '@/lib/permissions';
import { dropPhoto } from '@/lib/photo';
import { useSecureScreen } from '@/lib/secureScreen';
import { formatCnicInput } from '@/lib/validation';
import { enqueue } from '@/offline/queue';
import { sendEquipmentCreate } from '@/offline/send';
import type { EquipmentCreatePayload } from '@/offline/types';
import { useActiveOrg, useRole } from '@/store/session';
import { colors, spacing } from '@/theme';

import { EntryPhotoTiles, PolicyTag, SectionLabel, Stepper } from './components';
import { useEquipmentSaved } from './queries';
import {
  MAX_PEOPLE,
  MAX_QTY,
  VEHICLE_TYPES,
  addItem,
  changeQty,
  entryPhotosReady,
  entryPhotosToSend,
  newPassSchema,
  normalizePlate,
  plateInput,
  removeItem,
  type DraftItem,
  type EntryPhotos,
  type NewPassForm,
} from './rules';

const DIRECTIONS: EquipmentDirection[] = ['in', 'out'];
const DIRECTION_LABEL: Record<EquipmentDirection, TranslationKey> = { in: 'eq.dir.in', out: 'eq.dir.out' };

const close = () => (router.canGoBack() ? router.back() : router.replace('/equipment'));

/**
 * New vehicle and equipment pass (PRD section 5, UC-20): driver, vehicle and crew, purpose and
 * direction, the load with quantities, and entry photos per the organization's photo policy.
 * A scenario or a visit can pre-fill it (params: visitId, visitName, scenario, driverName, plate, purpose).
 */
export function NewEquipmentScreen() {
  // Rule 2: the screen shows the driver's CNIC.
  useSecureScreen();
  const role = useRole();
  if (!role || !can(role, 'equipment.create')) {
    return (
      <Screen title={t('eq.newTitle')} onBack={close} testID="eq-new-screen">
        <NotAllowedState />
      </Screen>
    );
  }
  return <NewPassFlow />;
}

function NewPassFlow() {
  const params = useLocalSearchParams<{ visitId?: string; visitName?: string; scenario?: string; driverName?: string; plate?: string; purpose?: string }>();
  const org = useActiveOrg();
  const settings = useOrgSettings();
  const toast = useToast();
  const offline = useIsOffline();
  const saved = useEquipmentSaved();
  const playbook = useOrgPlaybook();
  // The settings answer is the freshest; offline, the organization record from sign-in is used.
  const policy = settings.data?.photoPolicy ?? org?.photoPolicy ?? 'optional';
  const purposes = params.purpose && !playbook.equipmentPurposes.includes(params.purpose) ? [params.purpose, ...playbook.equipmentPurposes] : playbook.equipmentPurposes;

  const form = useForm<NewPassForm>({
    resolver: zodResolver(newPassSchema()),
    defaultValues: {
      driverName: params.driverName ?? '',
      driverCnic: '',
      phone: '',
      plate: plateInput(params.plate ?? ''),
      vehicleType: '',
      people: 1,
      helper: '',
      purpose: params.purpose ?? '',
      direction: 'in',
    },
    mode: 'onTouched',
  });
  const values = useWatch({ control: form.control });
  const errors = form.formState.errors;

  const [items, setItems] = useState<DraftItem[]>([]);
  const [itemName, setItemName] = useState('');
  const [itemQty, setItemQty] = useState(1);
  const [itemError, setItemError] = useState<string | null>(null);
  const [itemsError, setItemsError] = useState(false);
  const [photos, setPhotosState] = useState<EntryPhotos>({ vehicle: null, load: null });
  const [photoError, setPhotoError] = useState(false);
  // One key for this pass: a retry after a dropped connection does not issue it twice (rule 4).
  const [createKey] = useState(newIdempotencyKey);

  const setPhotos = (next: EntryPhotos) => {
    for (const k of ['vehicle', 'load'] as const) if (photos[k] && photos[k] !== next[k]) dropPhoto(photos[k]);
    setPhotosState(next);
    if (entryPhotosReady(policy, next)) setPhotoError(false);
  };

  const add = () => {
    const r = addItem(items, itemName, itemQty, newIdempotencyKey());
    if (r.error) {
      setItemError(r.error === 'name' ? t('eq.err.itemName') : t('eq.err.itemQty'));
      return;
    }
    setItems(r.items);
    setItemName('');
    setItemQty(1);
    setItemError(null);
    setItemsError(false);
  };

  const payload = (v: NewPassForm): EquipmentCreatePayload => ({
    input: {
      visitId: params.visitId || undefined,
      driverName: v.driverName.trim(),
      driverCnic: v.driverCnic,
      phone: v.phone.trim(),
      plate: normalizePlate(v.plate),
      vehicleType: v.vehicleType,
      people: v.people,
      helper: v.helper.trim() || undefined,
      purpose: v.purpose,
      scenario: params.scenario || undefined,
      direction: v.direction,
      items: items.map((i) => ({ name: i.name, qty: i.qty })),
    },
    photos: entryPhotosToSend(policy, photos).map((uri) => ({ uri, key: null })),
  });

  const saveOffline = async (p: EquipmentCreatePayload) => {
    if (!org) return;
    await enqueue({ kind: 'equipmentCreate', orgId: org.id, visitId: null, label: `${p.input.plate} · ${p.input.driverName}`, payload: p, idempotencyKey: createKey, localAt: new Date().toISOString() });
    toast.show(t('eq.savedOffline'), 'success');
    router.replace('/equipment');
  };

  const create = useMutation({
    mutationFn: async (p: EquipmentCreatePayload) => {
      if (offline || !org) return saveOffline(p).then(() => null);
      try {
        const pass = await sendEquipmentCreate(p, { orgId: org.id, idempotencyKey: createKey });
        p.photos.forEach((ph) => dropPhoto(ph.uri));
        return pass;
      } catch (e) {
        if (e instanceof ApiError && e.code === 'network') return saveOffline(p).then(() => null);
        throw e;
      }
    },
    onSuccess: (pass) => {
      if (!pass) return;
      saved(pass);
      toast.show(t('eq.issued', { number: pass.number }), 'success');
      router.replace({ pathname: '/equipment/[id]', params: { id: pass.id } });
    },
  });

  const submit = form.handleSubmit(
    (v) => {
      const noItems = items.length === 0;
      const noPhotos = !entryPhotosReady(policy, photos);
      setItemsError(noItems);
      setPhotoError(noPhotos);
      if (noItems || noPhotos) return;
      create.mutate(payload(v));
    },
    () => {
      setItemsError(items.length === 0);
      setPhotoError(!entryPhotosReady(policy, photos));
    },
  );

  return (
    <Screen
      title={t('eq.newTitle')}
      onBack={close}
      testID="eq-new-screen"
      footer={<Button label={t('eq.issue')} icon="ticket" loading={create.isPending} onPress={() => void submit()} testID="eq-issue" />}
    >
      {offline ? <Banner tone="warning" icon="wifiOff" text={t('eq.newOffline')} testID="eq-new-offline" /> : null}
      {params.visitName ? <Banner tone="info" icon="user" text={t('eq.withVisit', { name: params.visitName })} testID="eq-new-visit" /> : null}
      {create.error ? <Banner tone="danger" text={friendlyMessage(create.error)} testID="eq-new-error" /> : null}

      <SectionLabel>{t('eq.section.driver')}</SectionLabel>
      <Controller
        control={form.control}
        name="driverName"
        render={({ field }) => (
          <Input label={t('eq.driverName')} icon="user" placeholder={t('eq.driverNamePlaceholder')} value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={errors.driverName?.message} autoCapitalize="words" testID="eq-driver-name" />
        )}
      />
      <Controller
        control={form.control}
        name="driverCnic"
        render={({ field }) => (
          <Input
            label={t('eq.driverCnic')}
            icon="idCard"
            placeholder="12345-1234567-1"
            keyboardType="number-pad"
            value={field.value}
            onChangeText={(x) => field.onChange(formatCnicInput(x))}
            onBlur={field.onBlur}
            error={errors.driverCnic?.message}
            maxLength={15}
            testID="eq-driver-cnic"
          />
        )}
      />
      <Controller
        control={form.control}
        name="phone"
        render={({ field }) => (
          <Input label={t('eq.driverPhone')} icon="phone" placeholder="+92 300 1234567" keyboardType="phone-pad" value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={errors.phone?.message} testID="eq-driver-phone" />
        )}
      />

      <SectionLabel>{t('eq.section.vehicle')}</SectionLabel>
      <Controller
        control={form.control}
        name="plate"
        render={({ field }) => (
          <Input
            label={t('eq.plate')}
            icon="truck"
            placeholder={t('eq.platePlaceholder')}
            autoCapitalize="characters"
            autoCorrect={false}
            value={field.value}
            onChangeText={(x) => field.onChange(plateInput(x))}
            onBlur={field.onBlur}
            error={errors.plate?.message}
            testID="eq-plate"
          />
        )}
      />
      <View style={styles.chips}>
        {VEHICLE_TYPES.map((v) => (
          <Chip key={v} label={t(`eq.vehicle.${v}`)} shape="pill" selected={values.vehicleType === v} onPress={() => form.setValue('vehicleType', v, { shouldValidate: true })} />
        ))}
      </View>
      {errors.vehicleType ? (
        <Text variant="caption" color="danger">
          {errors.vehicleType.message}
        </Text>
      ) : null}
      <Card style={styles.peopleCard}>
        <View style={styles.flex}>
          <Text variant="bodyStrong">{t('eq.people')}</Text>
          <Text variant="caption" color="muted">
            {t('eq.peopleSub')}
          </Text>
        </View>
        <Stepper value={values.people ?? 1} min={1} max={MAX_PEOPLE} onChange={(n) => form.setValue('people', n)} lessLabel={t('eq.fewerPeople')} moreLabel={t('eq.morePeople')} testID="eq-people" />
      </Card>
      <Controller
        control={form.control}
        name="helper"
        render={({ field }) => <Input label={t('eq.helper')} icon="users" placeholder={t('eq.helperPlaceholder')} value={field.value} onChangeText={field.onChange} testID="eq-helper" />}
      />

      <SectionLabel>{t('eq.section.purpose')}</SectionLabel>
      <View style={styles.chips}>
        {purposes.map((p) => (
          <Chip key={p} label={p} shape="pill" selected={values.purpose === p} onPress={() => form.setValue('purpose', p, { shouldValidate: true })} />
        ))}
      </View>
      {errors.purpose ? (
        <Text variant="caption" color="danger">
          {errors.purpose.message}
        </Text>
      ) : null}
      <View style={styles.row}>
        {DIRECTIONS.map((d) => (
          <View key={d} style={styles.flex}>
            <Chip label={t(DIRECTION_LABEL[d])} selected={values.direction === d} onPress={() => form.setValue('direction', d)} />
          </View>
        ))}
      </View>

      <SectionLabel>{t('eq.section.items')}</SectionLabel>
      <View style={styles.addRow}>
        <View style={styles.flex}>
          <Input
            icon="list"
            accessibilityLabel={t('eq.itemName')}
            placeholder={t('eq.itemPlaceholder')}
            value={itemName}
            onChangeText={(x) => {
              setItemName(x);
              setItemError(null);
            }}
            onSubmitEditing={add}
            returnKeyType="done"
            error={itemError ?? undefined}
            testID="eq-item-name"
          />
        </View>
      </View>
      <View style={styles.addRow}>
        <Stepper value={itemQty} min={1} max={MAX_QTY} onChange={setItemQty} lessLabel={t('eq.less')} moreLabel={t('eq.more')} testID="eq-item-qty" />
        <Button label={t('eq.add')} icon="plus" variant="soft" size="medium" fullWidth={false} style={styles.flex} onPress={add} testID="eq-item-add" />
      </View>
      {items.length === 0 ? (
        <Text variant="caption" color={itemsError ? 'danger' : 'muted'} testID="eq-items-empty">
          {itemsError ? t('eq.err.items') : t('eq.noItems')}
        </Text>
      ) : (
        <Card padded={false} testID="eq-items">
          {items.map((i, n) => (
            <View key={i.key} style={[styles.itemRow, n > 0 && styles.divider]} testID={`eq-item-${n}`}>
              <Text variant="bodyStrong" style={styles.flex} numberOfLines={2}>
                {i.name}
              </Text>
              <Stepper
                value={i.qty}
                min={1}
                max={MAX_QTY}
                onChange={(next) => setItems(changeQty(items, i.key, next - i.qty))}
                lessLabel={t('eq.lessOf', { name: i.name })}
                moreLabel={t('eq.moreOf', { name: i.name })}
                testID={`eq-item-${n}-qty`}
              />
              <IconButton icon="close" label={t('eq.removeOf', { name: i.name })} onPress={() => setItems(removeItem(items, i.key))} testID={`eq-item-${n}-remove`} />
            </View>
          ))}
        </Card>
      )}

      {policy !== 'off' ? (
        <>
          <View style={styles.photoHead}>
            <SectionLabel>{t('eq.section.photos')}</SectionLabel>
            <PolicyTag policy={policy} />
          </View>
          <EntryPhotoTiles policy={policy} photos={photos} onChange={setPhotos} />
          {photoError ? (
            <View style={styles.row} testID="eq-photo-error">
              <Icon name="warning" size={16} color="danger" />
              <Text variant="caption" color="danger">
                {t('eq.err.photos')}
              </Text>
            </View>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  peopleCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  photoHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
