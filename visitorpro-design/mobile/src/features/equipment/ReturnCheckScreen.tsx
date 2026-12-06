import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ApiError, newIdempotencyKey } from '@/api';
import { friendlyMessage } from '@/api/errors';
import type { EquipmentItem, EquipmentPass, PhotoPolicy } from '@/api/schema';
import { Banner, Button, Card, Chip, EmptyState, Icon, Input, NotAllowedState, QueryView, Screen, Text, Toggle, useToast } from '@/components/ui';
import { PhotoCapture } from '@/features/visitors/register/PhotoCapture';
import { useOrgSettings } from '@/features/visitors/queries';
import { t, type TranslationKey } from '@/i18n';
import { useIsOffline } from '@/lib/network';
import { can } from '@/lib/permissions';
import { dropPhoto } from '@/lib/photo';
import { enqueue } from '@/offline/queue';
import { sendEquipmentReturn } from '@/offline/send';
import type { EquipmentReturnPayload } from '@/offline/types';
import { useActiveOrg, useRole } from '@/store/session';
import { colors, spacing } from '@/theme';

import { PolicyTag, SectionLabel, Stepper } from './components';
import { useEquipmentDetail, useEquipmentSaved } from './queries';
import { MAX_QTY, evaluateReturn, lineState, stillOut, type LineState, type ReturnDraft, type ReturnProblem } from './rules';

const CHECKS: TranslationKey[] = ['eq.check.0', 'eq.check.1', 'eq.check.2'];
const PROBLEM: Record<ReturnProblem, TranslationKey> = {
  count: 'eq.err.count',
  checks: 'eq.err.checks',
  photo: 'eq.err.photo',
  note: 'eq.err.note',
  partialExtra: 'eq.err.partialExtra',
  partialNothingLeft: 'eq.err.partialNothingLeft',
  partialChecks: 'eq.err.partialChecks',
};

/**
 * Return check (PRD section 5, UC-22 to UC-24): count each item still out, answer the three vehicle
 * checks, take the return photo per policy, and add a note when anything differs. All matching closes
 * as Verified; otherwise Issue, which alerts the admins. A partial return keeps the pass open.
 */
export function ReturnCheckScreen({ id }: { id: string }) {
  const role = useRole();
  const pass = useEquipmentDetail(id);
  const allowed = !!role && can(role, 'equipment.verify');
  return (
    <Screen title={t('eq.returnTitle')} onBack={() => router.back()} testID="eq-return-screen">
      {!allowed ? (
        <NotAllowedState />
      ) : (
        <QueryView query={pass}>{(e) => (e.status === 'out_on_site' ? <ReturnForm pass={e} /> : <EmptyState icon="check" title={t('eq.alreadyClosed')} />)}</QueryView>
      )}
    </Screen>
  );
}

function ReturnForm({ pass }: { pass: EquipmentPass }) {
  const org = useActiveOrg();
  const settings = useOrgSettings();
  const toast = useToast();
  const offline = useIsOffline();
  const saved = useEquipmentSaved();
  const policy: PhotoPolicy = settings.data?.photoPolicy ?? org?.photoPolicy ?? 'optional';

  const [draft, setDraft] = useState<ReturnDraft>({ counts: {}, checks: [null, null, null], photo: null, note: '', partial: false });
  const [newDriver, setNewDriver] = useState('');
  const [tried, setTried] = useState(false);
  // One key per return check: a retry after a dropped connection is not counted twice (rule 4).
  const [key] = useState(newIdempotencyKey);
  const items = pass.items.filter((i) => stillOut(i) > 0);
  const result = evaluateReturn(pass, draft, policy);

  const setCount = (item: EquipmentItem, n: number) => setDraft((d) => ({ ...d, counts: { ...d.counts, [item.id]: n } }));
  const setCheck = (i: number, v: boolean) => setDraft((d) => ({ ...d, checks: d.checks.map((c, j) => (j === i ? v : c)) }));
  const setPhoto = (p: { uri: string } | null) => {
    if (draft.photo && draft.photo !== p?.uri) dropPhoto(draft.photo);
    setDraft((d) => ({ ...d, photo: p?.uri ?? null }));
  };

  const payload = (): EquipmentReturnPayload => ({
    passId: pass.id,
    passNumber: pass.number,
    input: {
      items: items.map((i) => ({ itemId: i.id, qtyReturned: draft.counts[i.id] ?? 0 })),
      vehicleChecks: [draft.checks[0] === true, draft.checks[1] === true, draft.checks[2] === true],
      note: draft.note.trim() || undefined,
      driverName: draft.checks[1] === false && newDriver.trim() ? newDriver.trim() : undefined,
      partial: draft.partial || undefined,
    },
    photo: policy !== 'off' && draft.photo ? { uri: draft.photo, key: null } : null,
  });

  const saveOffline = async (p: EquipmentReturnPayload) => {
    if (!org) return;
    await enqueue({ kind: 'equipmentReturn', orgId: org.id, visitId: null, label: `${pass.number} · ${pass.plate}`, payload: p, idempotencyKey: key, localAt: new Date().toISOString() });
    toast.show(t('eq.returnQueued'), 'success');
    router.back();
  };

  const send = useMutation({
    mutationFn: async (p: EquipmentReturnPayload) => {
      if (offline || !org) return saveOffline(p).then(() => null);
      try {
        const next = await sendEquipmentReturn(p, { orgId: org.id, idempotencyKey: key });
        if (p.photo) dropPhoto(p.photo.uri);
        return next;
      } catch (e) {
        if (e instanceof ApiError && e.code === 'network') return saveOffline(p).then(() => null);
        throw e;
      }
    },
    onSuccess: (next) => {
      if (!next) return;
      saved(next);
      const message =
        next.status === 'out_on_site' ? t('eq.partialSaved', { number: next.number }) : next.status === 'verified' ? t('eq.closedVerified', { number: next.number }) : t('eq.closedIssue', { number: next.number });
      toast.show(message, next.status === 'issue' ? 'warning' : 'success');
      router.back();
    },
  });

  const submit = () => {
    setTried(true);
    if (result.problem) return;
    send.mutate(payload());
  };

  const label = result.outcome === 'partial' ? t('eq.savePartial') : result.outcome === 'issue' ? t('eq.closeIssue') : t('eq.closeVerified');

  return (
    <View style={styles.body}>
      <Card tone="primary">
        <Text variant="bodyStrong">{`${pass.plate} · ${pass.number}`}</Text>
        <Text variant="caption" color="muted">
          {t('eq.returnHead', { driver: pass.driverName })}
        </Text>
      </Card>
      {offline ? <Banner tone="warning" icon="wifiOff" text={t('eq.returnOffline')} testID="eq-return-offline" /> : null}
      {send.error ? <Banner tone="danger" text={friendlyMessage(send.error)} testID="eq-return-error" /> : null}

      <SectionLabel>{t('eq.itemsCounted', { counted: result.counted, total: result.total })}</SectionLabel>
      {items.map((item) => (
        <CountRow key={item.id} item={item} counted={draft.counts[item.id] ?? null} onCount={(n) => setCount(item, n)} />
      ))}

      <SectionLabel>{t('eq.vehicleChecks')}</SectionLabel>
      <Card>
        {CHECKS.map((k, i) => (
          <View key={k} style={[styles.check, i > 0 && styles.divider]} testID={`eq-check-${i}`}>
            <Text variant="bodySmall" style={styles.flex}>
              {t(k)}
            </Text>
            <View style={styles.yesNo}>
              <Chip label={t('eq.yes')} selected={draft.checks[i] === true} onPress={() => setCheck(i, true)} />
              <Chip label={t('eq.no')} selected={draft.checks[i] === false} onPress={() => setCheck(i, false)} />
            </View>
          </View>
        ))}
        {draft.checks[1] === false ? (
          <Input label={t('eq.newDriver')} placeholder={t('eq.newDriverPlaceholder')} value={newDriver} onChangeText={setNewDriver} autoCapitalize="words" testID="eq-new-driver" />
        ) : null}
      </Card>

      <Card>
        <Toggle value={draft.partial} onValueChange={(v) => setDraft((d) => ({ ...d, partial: v }))} label={t('eq.partial')} description={t('eq.partialSub')} />
      </Card>

      {policy !== 'off' && !draft.partial ? (
        <>
          <View style={styles.photoHead}>
            <SectionLabel>{t('eq.returnPhoto')}</SectionLabel>
            <PolicyTag policy={policy} />
          </View>
          <PhotoCapture purpose="equipment_return" name="eq-return" hint={t('eq.returnPhotoHint')} captured={draft.photo ? { uri: draft.photo } : null} onCaptured={setPhoto} required={policy === 'required'} />
        </>
      ) : null}

      <Input
        label={t('eq.note')}
        placeholder={t('eq.notePlaceholder')}
        value={draft.note}
        onChangeText={(note) => setDraft((d) => ({ ...d, note }))}
        multiline
        error={tried && result.problem === 'note' ? t('eq.err.note') : undefined}
        testID="eq-note"
      />

      {tried && result.problem && result.problem !== 'note' ? (
        <View style={styles.rowCenter} testID="eq-return-problem">
          <Icon name="warning" size={16} color="danger" />
          <Text variant="caption" color="danger">
            {t(PROBLEM[result.problem])}
          </Text>
        </View>
      ) : null}
      <Button label={label} variant={result.outcome === 'issue' ? 'danger' : 'primary'} icon="check" loading={send.isPending} onPress={submit} testID="eq-return-submit" />
    </View>
  );
}

const LINE_TEXT: Record<LineState['kind'], (s: LineState) => { text: string; color: 'success' | 'danger' | 'warning' | 'muted' }> = {
  uncounted: () => ({ text: t('eq.line.uncounted'), color: 'muted' }),
  matches: () => ({ text: t('eq.line.matches'), color: 'success' }),
  short: (s) => ({ text: t('eq.line.short', { by: s.kind === 'short' ? s.by : 0 }), color: 'danger' }),
  extra: (s) => ({ text: t('eq.line.extra', { by: s.kind === 'extra' ? s.by : 0 }), color: 'warning' }),
};

function CountRow({ item, counted, onCount }: { item: EquipmentItem; counted: number | null; onCount: (n: number) => void }) {
  const out = stillOut(item);
  const state = lineState(item, counted);
  const line = LINE_TEXT[state.kind](state);
  return (
    <Card testID={`eq-count-${item.id}`}>
      <View style={styles.rowCenter}>
        <View style={styles.flex}>
          <Text variant="bodyStrong">{item.name}</Text>
          <Text variant="caption" color="muted">
            {out === item.qtyExpected ? t('eq.onPass', { qty: item.qtyExpected }) : t('eq.stillOut', { qty: out, listed: item.qtyExpected })}
          </Text>
        </View>
        <Stepper
          value={counted ?? out}
          min={0}
          max={MAX_QTY}
          onChange={onCount}
          lessLabel={t('eq.lessOf', { name: item.name })}
          moreLabel={t('eq.moreOf', { name: item.name })}
          testID={`eq-count-${item.id}-qty`}
        />
      </View>
      <View style={styles.rowCenter}>
        <Text variant="caption" color={line.color} style={styles.flex} testID={`eq-count-${item.id}-state`}>
          {line.text}
        </Text>
        {state.kind !== 'matches' ? <Button label={t('eq.matchesBtn')} size="medium" variant="soft" fullWidth={false} onPress={() => onCount(out)} testID={`eq-count-${item.id}-match`} /> : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md },
  flex: { flex: 1 },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  check: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  yesNo: { flexDirection: 'row', gap: spacing.xs },
  photoHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
