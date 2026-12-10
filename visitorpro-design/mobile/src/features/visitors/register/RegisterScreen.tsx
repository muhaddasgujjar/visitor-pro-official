import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { api, ApiError, friendlyMessage, newIdempotencyKey } from '@/api';
import type { CreateVisitResponse, Host, IdType, Settings } from '@/api/schema';
import { FormInput } from '@/components/form/FormInput';
import { Banner, Button, Card, Checkbox, Chip, ErrorState, Input, LoadingState, Screen, Text, useToast } from '@/components/ui';
import { useOrgPlaybook } from '@/features/playbooks/useOrgPlaybook';
import { parseScenarioDetails } from '@/features/tools/rules';
import { t, type TranslationKey } from '@/i18n';
import { useIsOffline } from '@/lib/network';
import { can } from '@/lib/permissions';
import { dropPhoto } from '@/lib/photo';
import { useSecureScreen } from '@/lib/secureScreen';
import { formatCnicInput } from '@/lib/validation';
import { enqueue } from '@/offline/queue';
import { sendRegistration } from '@/offline/send';
import { SyncBanner, WaitingBadge } from '@/offline/SyncBanner';
import type { RegisterPayload } from '@/offline/types';
import { useActiveOrg, useRole, useSessionStore } from '@/store/session';
import { spacing } from '@/theme';

import { VisitorRow } from '../components';
import { CONSENT_POLICY_VERSION } from '../consent';
import { useHosts, useOrgSettings, visitsKey } from '../queries';
import { PassView } from './PassView';
import { PhotoCapture } from './PhotoCapture';
import {
  checkOutcome,
  idStepReady,
  overrideNoteValid,
  photoStepReady,
  registrationSchema,
  registrationSteps,
  STEP_FIELDS,
  type CheckOutcome,
  type RegisterPolicy,
  type RegisterStep,
  type RegistrationForm,
} from './rules';

const ID_TYPES: { value: IdType; label: TranslationKey }[] = [
  { value: 'cnic', label: 'visit.idType.cnic' },
  { value: 'passport', label: 'visit.idType.passport' },
  { value: 'licence', label: 'visit.idType.licence' },
];

const STEP_TITLE: Record<RegisterStep, { title: TranslationKey; sub: TranslationKey }> = {
  details: { title: 'register.details.title', sub: 'register.details.sub' },
  visit: { title: 'register.visit.title', sub: 'register.visit.sub' },
  id: { title: 'register.id.title', sub: 'register.id.sub' },
  photo: { title: 'register.photo.title', sub: 'register.photo.sub' },
  consent: { title: 'register.consent.title', sub: 'register.consent.sub' },
};

const close = () => (router.canGoBack() ? router.back() : router.replace('/home'));

/** Walk-in registration: details, visit, ID, photo (per policy), consent, then the issued pass. */
export function RegisterScreen() {
  // Rule 2: the flow shows the ID number and the ID photo.
  useSecureScreen();
  const settings = useOrgSettings();
  const hosts = useHosts();
  if (settings.data && hosts.data) return <RegisterFlow settings={settings.data} hosts={hosts.data} />;
  const failed = settings.error ?? hosts.error;
  return (
    <Screen title={t('register.title')} onBack={close} testID="register-screen">
      {failed ? (
        <ErrorState error={failed} onRetry={() => void Promise.all([settings.refetch(), hosts.refetch()])} />
      ) : (
        <LoadingState />
      )}
    </Screen>
  );
}

function RegisterFlow({ settings, hosts }: { settings: Settings; hosts: Host[] }) {
  const org = useActiveOrg();
  const role = useRole();
  const userId = useSessionStore((s) => s.user?.id ?? '');
  const toast = useToast();
  const offline = useIsOffline();
  const client = useQueryClient();

  const policy: RegisterPolicy = { requireIdScan: settings.requireIdScan, photoPolicy: settings.photoPolicy, consent: settings.consent };
  const steps = registrationSteps(policy);
  // A scenario from the tools screen pre-fills the name and purpose and carries its answers along.
  const fromScenario = useLocalSearchParams<{ name?: string; purpose?: string; scenario?: string; details?: string }>();
  const [scenario] = useState(() => ({ id: fromScenario.scenario || undefined, details: parseScenarioDetails(fromScenario.details) }));
  const playbook = useOrgPlaybook();
  const typePurposes = org ? playbook.purposes : [];
  const purposes = fromScenario.purpose && !typePurposes.includes(fromScenario.purpose) ? [fromScenario.purpose, ...typePurposes] : typePurposes;
  const canOverride = !!role && can(role, 'watchlist.override');

  const form = useForm<RegistrationForm>({
    resolver: zodResolver(registrationSchema(policy)),
    defaultValues: {
      name: fromScenario.name ?? '',
      phone: '',
      company: '',
      // Staff and admins usually host their own walk-ins; guards pick the host.
      hostId: hosts.some((h) => h.id === userId) ? userId : '',
      purpose: fromScenario.purpose ?? '',
      idType: 'cnic',
      idNumber: '',
    },
    mode: 'onTouched',
  });
  const values = useWatch({ control: form.control });

  const [index, setIndex] = useState(0);
  const step = steps[index] ?? 'details';
  const [idPhoto, setIdPhotoState] = useState<{ uri: string } | null>(null);
  const [photo, setPhotoState] = useState<{ uri: string } | null>(null);
  // A retaken photo replaces the kept file.
  const setIdPhoto = (next: { uri: string } | null) => {
    if (idPhoto && idPhoto.uri !== next?.uri) dropPhoto(idPhoto.uri);
    setIdPhotoState(next);
  };
  const setPhoto = (next: { uri: string } | null) => {
    if (photo && photo.uri !== next?.uri) dropPhoto(photo.uri);
    setPhotoState(next);
  };
  // Offline, the duplicate and watchlist checks cannot run here; the server screens at sync.
  const [checkSkipped, setCheckSkipped] = useState(false);
  const [queued, setQueued] = useState(false);
  const [outcome, setOutcome] = useState<CheckOutcome | null>(null);
  const [overrideNote, setOverrideNote] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [consent, setConsent] = useState(false);
  const [result, setResult] = useState<CreateVisitResponse | null>(null);
  // One key for this registration: a retry after a dropped connection does not register twice.
  const [createKey] = useState(newIdempotencyKey);

  const check = useMutation({
    mutationFn: () => {
      const v = form.getValues();
      return api.visits.check({ name: v.name, phone: v.phone, idType: v.idNumber ? v.idType : undefined, idNumber: v.idNumber || undefined });
    },
  });

  const payload = (): RegisterPayload => {
    const v = form.getValues();
    return {
      input: {
        visitor: { name: v.name.trim(), phone: v.phone, company: v.company.trim() || undefined, idType: v.idNumber ? v.idType : undefined, idNumber: v.idNumber || undefined },
        hostId: v.hostId,
        purpose: v.purpose,
        scenario: scenario.id,
        scenarioDetails: scenario.details,
        consent: policy.consent ? consent : true,
        consentVersion: policy.consent ? CONSENT_POLICY_VERSION : undefined,
        watchlistOverrideNote: overrideNote ?? undefined,
      },
      idPhoto: idPhoto ? { uri: idPhoto.uri, key: null } : null,
      photo: photo ? { uri: photo.uri, key: null } : null,
    };
  };

  /** Rule 4: offline (or when the connection drops while sending), the walk-in is saved to the queue. */
  const saveOffline = async (p: RegisterPayload, localAt: string) => {
    if (!org) return;
    await enqueue({ kind: 'register', orgId: org.id, visitId: null, label: p.input.visitor.name, payload: p, idempotencyKey: createKey, localAt });
    setQueued(true);
  };

  const create = useMutation({
    mutationFn: async () => {
      const p = payload();
      const localAt = new Date().toISOString();
      if (offline || !org) return saveOffline(p, localAt).then(() => null);
      try {
        const r = await sendRegistration(p, { orgId: org.id, idempotencyKey: createKey });
        [p.idPhoto?.uri, p.photo?.uri].forEach((u) => u && dropPhoto(u));
        return r;
      } catch (e) {
        if (e instanceof ApiError && e.code === 'network') return saveOffline(p, localAt).then(() => null);
        throw e;
      }
    },
    onSuccess: (r) => {
      if (!r) return;
      setResult(r);
      void client.invalidateQueries({ queryKey: visitsKey(org?.id ?? null) });
    },
    onError: (e) => {
      if (e instanceof ApiError && e.code === 'watchlist_match') {
        setOutcome({ kind: 'watchlist', reason: e.message, canOverride });
        return;
      }
      toast.show(friendlyMessage(e), 'warning');
    },
  });

  if (result) return <PassView sendable result={result} onDone={() => router.replace({ pathname: '/visit/[id]', params: { id: result.visit.id } })} />;
  if (queued) return <QueuedView name={form.getValues('name').trim()} />;

  const advance = () => setIndex((i) => Math.min(i + 1, steps.length - 1));
  const isLast = index === steps.length - 1;

  const next = async () => {
    const ok = await form.trigger(STEP_FIELDS[step]);
    if (!ok) return;
    if (step === 'id') {
      if (!idStepReady(policy, { idNumber: form.getValues('idNumber'), idPhoto: idPhoto?.uri ?? null })) {
        toast.show(t('register.idPhotoNeeded'), 'warning');
        return;
      }
      // Duplicate and watchlist pre-check, once the ID is known. Offline it is skipped (the server still
      // screens the watchlist when the queued registration syncs).
      if (offline) setCheckSkipped(true);
      else {
        try {
          const found = checkOutcome(await check.mutateAsync(), canOverride);
          setCheckSkipped(false);
          setOutcome(found);
          if (found.kind !== 'clear') return;
        } catch (e) {
          if (!(e instanceof ApiError && e.code === 'network')) {
            toast.show(friendlyMessage(e), 'warning');
            return;
          }
          setCheckSkipped(true);
        }
      }
    }
    if (step === 'photo' && !photoStepReady(policy, photo?.uri ?? null)) {
      toast.show(t('register.photoNeeded'), 'warning');
      return;
    }
    if (isLast) {
      create.mutate();
      return;
    }
    advance();
  };

  const back = () => {
    if (outcome && outcome.kind !== 'clear' && !(outcome.kind === 'watchlist' && overrideNote)) {
      setOutcome(null);
      return;
    }
    if (index === 0) close();
    else setIndex(index - 1);
  };

  // A duplicate warning or a watchlist block sits between the ID step and the rest.
  const pendingOutcome = step === 'id' && outcome && outcome.kind !== 'clear' && !(outcome.kind === 'watchlist' && overrideNote);
  const consentMissing = step === 'consent' && !consent;
  const cameraBlocked = (step === 'id' && policy.requireIdScan && !idPhoto) || (step === 'photo' && policy.photoPolicy === 'required' && !photo);

  const footer = pendingOutcome ? null : (
    <>
      {offline && isLast ? <Banner tone="info" icon="wifiOff" text={t('register.offlineSave')} testID="register-offline-save" /> : null}
      <Button
        label={isLast ? (policy.consent ? t('register.agreeIssue') : t('register.issuePass')) : t('common.continue')}
        onPress={() => void next()}
        loading={check.isPending || create.isPending}
        disabled={consentMissing || cameraBlocked}
        testID="register-next"
      />
      {step === 'photo' && policy.photoPolicy === 'optional' && !photo ? (
        <Button label={t('register.skipPhoto')} variant="line" onPress={() => void next()} testID="register-skip-photo" />
      ) : null}
    </>
  );

  return (
    <Screen
      title={t('register.title')}
      onBack={back}
      headerRight={
        <Text variant="label" color="muted" style={styles.counter}>
          {t('register.stepOf', { step: index + 1, count: steps.length })}
        </Text>
      }
      footer={footer}
      testID="register-screen"
    >
      {pendingOutcome && outcome.kind === 'duplicate' ? (
        <View style={styles.gap} testID="register-duplicate">
          <Banner tone="warning" text={t('register.duplicate', { count: outcome.visits.length })} />
          {outcome.visits.map((v) => (
            <VisitorRow key={v.id} visit={v} onPress={() => router.push({ pathname: '/visit/[id]', params: { id: v.id } })} />
          ))}
          <Button
            label={t('register.continueAnyway')}
            onPress={() => {
              setOutcome({ kind: 'clear' });
              advance();
            }}
            testID="register-duplicate-continue"
          />
          <Button label={t('common.back')} variant="line" onPress={() => setOutcome(null)} />
        </View>
      ) : null}

      {pendingOutcome && outcome.kind === 'watchlist' ? (
        <View style={styles.gap} testID="register-watchlist">
          <Card tone="danger">
            <Text variant="headline" color="danger">
              {t('register.watchlistTitle')}
            </Text>
            <Text variant="bodySmall">{t('register.watchlistBody', { reason: outcome.reason })}</Text>
          </Card>
          {outcome.canOverride ? (
            <>
              <Input
                label={t('register.overrideNote')}
                hint={t('register.overrideHint')}
                value={noteDraft}
                onChangeText={setNoteDraft}
                multiline
                testID="register-override-note"
              />
              <Button
                label={t('register.overrideLetIn')}
                variant="danger"
                disabled={!overrideNoteValid(noteDraft)}
                onPress={() => {
                  setOverrideNote(noteDraft.trim());
                  advance();
                }}
                testID="register-override"
              />
            </>
          ) : (
            <Banner tone="info" text={t('register.watchlistCallSecurity')} />
          )}
          <Button label={t('register.cancelRegistration')} variant="line" onPress={close} testID="register-cancel" />
        </View>
      ) : null}

      {pendingOutcome ? null : (
        <View style={styles.gap}>
          <View>
            <Text variant="title">{t(STEP_TITLE[step].title)}</Text>
            <Text variant="bodySmall" color="muted">
              {t(STEP_TITLE[step].sub)}
            </Text>
          </View>
          <SyncBanner />
          {overrideNote && step !== 'id' ? <Banner tone="warning" text={t('register.overrideActive')} testID="register-override-active" /> : null}
          {checkSkipped && step !== 'details' && step !== 'visit' ? <Banner tone="info" icon="wifiOff" text={t('register.checkSkipped')} testID="register-check-skipped" /> : null}

          {step === 'details' ? (
            <>
              <FormInput control={form.control} name="name" label={t('register.name')} autoCapitalize="words" testID="register-name" />
              <FormInput control={form.control} name="phone" label={t('register.phone')} keyboardType="phone-pad" placeholder="+92 300 1234567" testID="register-phone" />
              <FormInput control={form.control} name="company" label={t('register.company')} testID="register-company" />
            </>
          ) : null}

          {step === 'visit' ? (
            <>
              <Text variant="label">{t('register.host')}</Text>
              <View style={styles.chips}>
                {hosts.map((h) => (
                  <Chip key={h.id} label={h.name} shape="pill" selected={values.hostId === h.id} onPress={() => form.setValue('hostId', h.id, { shouldValidate: true })} />
                ))}
              </View>
              {form.formState.errors.hostId ? <Text variant="caption" color="danger">{form.formState.errors.hostId.message}</Text> : null}
              <Text variant="label">{t('register.purpose')}</Text>
              <View style={styles.chips}>
                {purposes.map((p) => (
                  <Chip key={p} label={p} shape="pill" selected={values.purpose === p} onPress={() => form.setValue('purpose', p, { shouldValidate: true })} />
                ))}
              </View>
              {form.formState.errors.purpose ? <Text variant="caption" color="danger">{form.formState.errors.purpose.message}</Text> : null}
            </>
          ) : null}

          {step === 'id' ? (
            <>
              <Text variant="label">{t('register.idType')}</Text>
              <View style={styles.chips}>
                {ID_TYPES.map((it) => (
                  <Chip
                    key={it.value}
                    label={t(it.label)}
                    selected={values.idType === it.value}
                    onPress={() => {
                      form.setValue('idType', it.value);
                      form.setValue('idNumber', '');
                    }}
                  />
                ))}
              </View>
              <Controller
                control={form.control}
                name="idNumber"
                render={({ field, fieldState }) => (
                  <Input
                    label={policy.requireIdScan ? t('register.idNumber') : `${t('register.idNumber')} (${t('common.optional')})`}
                    value={field.value}
                    onBlur={field.onBlur}
                    onChangeText={(text) => field.onChange(values.idType === 'cnic' ? formatCnicInput(text) : text.toUpperCase())}
                    keyboardType={values.idType === 'cnic' ? 'number-pad' : 'default'}
                    placeholder={values.idType === 'cnic' ? '12345-1234567-1' : undefined}
                    error={fieldState.error?.message}
                    testID="register-id-number"
                  />
                )}
              />
              <PhotoCapture purpose="id_image" hint={t('register.idFrameHint')} captured={idPhoto} onCaptured={setIdPhoto} required={policy.requireIdScan} />
              <Banner tone="info" text={t('register.idEncrypted')} />
            </>
          ) : null}

          {step === 'photo' ? (
            <PhotoCapture
              purpose="visitor_photo"
              facing="front"
              hint={t('register.photoFrameHint')}
              captured={photo}
              onCaptured={setPhoto}
              required={policy.photoPolicy === 'required'}
            />
          ) : null}

          {step === 'consent' ? (
            <Card>
              <Text variant="bodySmall" style={styles.consentText}>
                {t('register.consentText', { org: org?.name ?? '' })}
              </Text>
              <Checkbox label={t('register.consentCheck')} checked={consent} onChange={setConsent} />
              <Text variant="caption" color="muted" testID="register-consent-version">
                {t('register.consentVersion', { version: CONSENT_POLICY_VERSION })}
              </Text>
            </Card>
          ) : null}
        </View>
      )}
    </Screen>
  );
}

/** A walk-in saved on the phone: it registers, and its pass is issued, when the connection is back. */
function QueuedView({ name }: { name: string }) {
  return (
    <Screen title={t('register.title')} footer={<Button label={t('common.done')} onPress={() => router.replace('/home')} testID="register-queued-done" />} testID="register-queued">
      <Card tone="warning">
        <View style={styles.queuedHead}>
          <Text variant="headline" style={styles.flex}>
            {name}
          </Text>
          <WaitingBadge />
        </View>
        <Text variant="bodySmall">{t('register.queuedBody')}</Text>
      </Card>
      <SyncBanner />
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  counter: { width: 44, textAlign: 'right' },
  consentText: { marginBottom: spacing.md },
  queuedHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  flex: { flex: 1 },
});
