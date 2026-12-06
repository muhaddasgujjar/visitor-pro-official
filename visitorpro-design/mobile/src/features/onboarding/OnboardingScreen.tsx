import { useMutation, useQuery } from '@tanstack/react-query';
import { router, useCanGoBack } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { api, friendlyMessage, newIdempotencyKey } from '@/api';
import type { MyOrganization, OrgSize, RetentionDays } from '@/api/schema';
import { Avatar, Banner, Button, Card, Checkbox, Chip, ErrorState, Icon, Input, LoadingState, Screen, Text, Toggle } from '@/components/ui';
import { avatarTints } from '@/components/ui/Avatar';
import { reloadOrgs, setUser, signOut } from '@/features/auth/session';
import { PLAYBOOKS } from '@/features/playbooks/data';
import { orgTypes } from '@/features/playbooks/types';
import { t } from '@/i18n';
import { useIsOffline } from '@/lib/network';
import { useSessionStore } from '@/store/session';
import { colors, radius, spacing } from '@/theme';

import { clearDraft, loadDraft, newDraft, saveDraft, STEPS, type OnboardingDraft, type OnboardingFlow, type StepId } from './draft';
import { validateStep } from './steps';

const sizes: OrgSize[] = ['1-10', '11-50', '51-200', '200+'];
const retentions: RetentionDays[] = [30, 90, 180, 365];

/** Loads the saved draft first, so the flow resumes on the step the user left. */
export function OnboardingScreen({ flow }: { flow: OnboardingFlow }) {
  const user = useSessionStore((s) => s.user);
  const draft = useQuery({
    queryKey: ['onboarding-draft', user?.id, flow],
    queryFn: async () => (user ? await loadDraft(user.id, flow) : null),
    enabled: !!user,
    gcTime: 0,
    staleTime: Infinity,
  });
  if (!user || draft.isPending) return <LoadingState />;
  if (draft.error) return <ErrorState error={draft.error} onRetry={() => void draft.refetch()} />;
  const initial =
    draft.data ??
    newDraft(flow, newIdempotencyKey(), { name: user.name, phone: user.phone ?? '', title: user.title ?? '', avatarPreset: user.avatarPreset });
  return <OnboardingFlowView flow={flow} userId={user.id} initial={initial} />;
}

function OnboardingFlowView({ flow, userId, initial }: { flow: OnboardingFlow; userId: string; initial: OnboardingDraft }) {
  const canGoBack = useCanGoBack();
  const offline = useIsOffline();
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState<MyOrganization | null>(null);
  const steps = STEPS[flow];
  const index = Math.max(0, steps.indexOf(draft.step));

  /** Every change is written to the device straight away, so a closed app resumes here. */
  const update = (patch: Partial<OnboardingDraft>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    saveDraft(userId, flow, next).catch(() => undefined);
  };
  const goTo = (step: StepId) => {
    setErrors({});
    update({ step });
  };

  const saveProfile = useMutation({
    mutationFn: () =>
      api.me.update({
        name: draft.profile.name.trim(),
        phone: draft.profile.phone.trim() || null,
        title: draft.profile.title.trim() || null,
        avatarPreset: draft.profile.avatarPreset,
      }),
    onSuccess: (me) => {
      setUser(me);
      goTo(steps[index + 1] as StepId);
    },
  });

  const finish = useMutation({
    mutationFn: async () => {
      let orgId = draft.createdOrgId;
      if (!orgId) {
        const org = await api.orgs.create(
          { name: draft.org.name.trim(), type: draft.org.type ?? 'office', size: draft.size, siteName: draft.siteName.trim() },
          draft.createKey,
        );
        orgId = org.id;
        update({ createdOrgId: orgId });
      }
      const p = draft.policies;
      await api.settings.update(
        {
          requireIdScan: p.requireIdScan,
          photoPolicy: p.photoPolicy,
          requirePhoto: p.photoPolicy === 'required',
          hostApproval: p.hostApproval,
          consent: p.consent,
          retentionDays: p.retentionDays,
        },
        { orgId },
      );
      const orgs = await reloadOrgs(orgId);
      await clearDraft(userId, flow);
      return orgs.find((o) => o.id === orgId) ?? null;
    },
    onSuccess: (org) => setDone(org),
  });

  const next = () => {
    const found = validateStep(draft.step, draft);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    if (draft.step === 'profile') return saveProfile.mutate();
    if (draft.step === 'policies') return finish.mutate();
    goTo(steps[index + 1] as StepId);
  };
  const back = () => {
    if (index > 0) goTo(steps[index - 1] as StepId);
    else if (router.canGoBack()) router.back();
  };

  if (done) return <DoneView org={done} firstName={draft.profile.name.split(' ')[0] ?? ''} />;

  const busy = saveProfile.isPending || finish.isPending;
  const error = saveProfile.error ?? finish.error;
  const joining = draft.step === 'org' && draft.orgMode === 'join';

  return (
    <Screen
      // A new key per step remounts the scroll view, so every step starts at the top.
      key={draft.step}
      testID={`onboarding-step-${draft.step}`}
      onBack={index > 0 || (flow === 'additional' && canGoBack) ? back : undefined}
      title={flow === 'additional' ? t('onboarding.newOrgTitle') : undefined}
      headerRight={
        flow === 'first' && index === 0 ? (
          <Button label={t('profile.logout')} variant="line" size="medium" fullWidth={false} onPress={() => void signOut()} />
        ) : undefined
      }
      offlineMessage={t('states.offlineForm')}
      footer={
        joining ? (
          <Button label={t('onboarding.joinGo')} icon="key" onPress={() => router.push('/join')} testID="onboarding-join" />
        ) : (
          <Button
            label={draft.step === 'policies' ? t('onboarding.finish') : t('onboarding.next')}
            loading={busy}
            disabled={busy || offline}
            onPress={next}
            testID="onboarding-next"
          />
        )
      }
    >
      <View style={styles.progressRow}>
        <Text variant="label" color="muted">
          {t('onboarding.step', { current: index + 1, total: steps.length })}
        </Text>
        <View style={styles.bars}>
          {steps.map((s, i) => (
            <View key={s} style={[styles.bar, i <= index && styles.barOn]} />
          ))}
        </View>
      </View>
      {error ? <Banner text={friendlyMessage(error)} testID="onboarding-error" /> : null}
      {draft.step === 'profile' ? <ProfileStep draft={draft} errors={errors} update={update} /> : null}
      {draft.step === 'org' ? <OrgStep draft={draft} errors={errors} update={update} /> : null}
      {draft.step === 'size' ? <SizeStep draft={draft} update={update} /> : null}
      {draft.step === 'site' ? <SiteStep draft={draft} errors={errors} update={update} /> : null}
      {draft.step === 'policies' ? <PoliciesStep draft={draft} errors={errors} update={update} /> : null}
    </Screen>
  );
}

type StepProps = { draft: OnboardingDraft; errors?: Record<string, string>; update: (patch: Partial<OnboardingDraft>) => void };

function Heading({ title, body }: { title: string; body: string }) {
  return (
    <View style={styles.heading}>
      <Text variant="display" accessibilityRole="header">
        {title}
      </Text>
      <Text variant="body" color="muted">
        {body}
      </Text>
    </View>
  );
}

function ProfileStep({ draft, errors = {}, update }: StepProps) {
  const p = draft.profile;
  const set = (patch: Partial<OnboardingDraft['profile']>) => update({ profile: { ...p, ...patch } });
  return (
    <>
      <Heading title={t('onboarding.profileTitle', { name: p.name.split(' ')[0] ?? '' })} body={t('onboarding.profileBody')} />
      <Text variant="label">{t('onboarding.avatar')}</Text>
      <View style={styles.wrap}>
        {avatarTints.map((tint, i) => (
          <Pressable
            key={tint}
            accessibilityRole="radio"
            accessibilityLabel={t('onboarding.avatarOption', { number: i + 1 })}
            accessibilityState={{ selected: p.avatarPreset === i }}
            onPress={() => set({ avatarPreset: i })}
            style={[styles.avatarPick, p.avatarPreset === i && styles.avatarPicked]}
          >
            <Avatar name={p.name || '?'} size={52} color={tint} />
          </Pressable>
        ))}
      </View>
      <Input label={t('onboarding.fullName')} value={p.name} onChangeText={(name) => set({ name })} error={errors.name} autoComplete="name" testID="onb-name" />
      <Input
        label={t('onboarding.mobile')}
        hint={t('common.optional')}
        placeholder={t('onboarding.mobilePlaceholder')}
        value={p.phone}
        onChangeText={(phone) => set({ phone })}
        error={errors.phone}
        keyboardType="phone-pad"
        icon="phone"
        testID="onb-phone"
      />
      <Input
        label={t('onboarding.jobTitle')}
        hint={t('common.optional')}
        placeholder={t('onboarding.jobTitlePlaceholder')}
        value={p.title}
        onChangeText={(title) => set({ title })}
        icon="briefcase"
        testID="onb-title"
      />
    </>
  );
}

function OrgStep({ draft, errors = {}, update }: StepProps) {
  const selected = draft.org.type ? PLAYBOOKS[draft.org.type] : null;
  return (
    <>
      <Heading title={t('onboarding.orgTitle')} body={t('onboarding.orgBody')} />
      <View style={styles.segment} accessibilityRole="radiogroup">
        {(['create', 'join'] as const).map((mode) => (
          <Chip
            key={mode}
            label={mode === 'create' ? t('onboarding.createNew') : t('onboarding.joinWithCode')}
            selected={draft.orgMode === mode}
            onPress={() => update({ orgMode: mode })}
          />
        ))}
      </View>
      {draft.orgMode === 'join' ? (
        <Card tone="primary">
          <View style={styles.cardRow}>
            <Icon name="key" color="primaryDark" />
            <Text variant="bodySmall" color="inkSoft" style={styles.flex}>
              {t('onboarding.joinBody')}
            </Text>
          </View>
        </Card>
      ) : (
        <>
          <Input
            label={t('onboarding.orgName')}
            placeholder={t('onboarding.orgNamePlaceholder')}
            value={draft.org.name}
            onChangeText={(name) => update({ org: { ...draft.org, name } })}
            error={errors.orgName}
            icon="building"
            testID="onb-org-name"
          />
          <Text variant="label">{t('onboarding.orgType')}</Text>
          <View style={styles.wrap}>
            {orgTypes.map((type) => (
              <Chip key={type} label={PLAYBOOKS[type].label} selected={draft.org.type === type} onPress={() => update({ org: { ...draft.org, type } })} />
            ))}
          </View>
          {errors.orgType ? <Banner text={errors.orgType} /> : null}
          {selected ? (
            <Card tone="primary">
              <Text variant="bodySmall" color="inkSoft">
                {selected.tagline}
              </Text>
            </Card>
          ) : null}
        </>
      )}
    </>
  );
}

function SizeStep({ draft, update }: StepProps) {
  return (
    <>
      <Heading title={t('onboarding.sizeTitle')} body={t('onboarding.sizeBody')} />
      <View style={styles.wrap} accessibilityRole="radiogroup">
        {sizes.map((size) => (
          <Chip key={size} label={t(`onboarding.size.${size}`)} selected={draft.size === size} onPress={() => update({ size })} />
        ))}
      </View>
    </>
  );
}

function SiteStep({ draft, errors = {}, update }: StepProps) {
  return (
    <>
      <Heading title={t('onboarding.siteTitle')} body={t('onboarding.siteBody')} />
      <Input
        label={t('onboarding.siteName')}
        placeholder={t('onboarding.siteNamePlaceholder')}
        value={draft.siteName}
        onChangeText={(siteName) => update({ siteName })}
        error={errors.siteName}
        icon="pin"
        testID="onb-site"
      />
      <Banner tone="info" icon="shield" text={t('onboarding.adminNote')} />
    </>
  );
}

function PoliciesStep({ draft, errors = {}, update }: StepProps) {
  const p = draft.policies;
  const set = (patch: Partial<OnboardingDraft['policies']>) => update({ policies: { ...p, ...patch } });
  return (
    <>
      <Heading title={t('onboarding.policiesTitle')} body={t('onboarding.policiesBody')} />
      <Card padded={false}>
        <View style={styles.toggles}>
          <Toggle label={t('onboarding.policy.id')} description={t('onboarding.policy.idSub')} value={p.requireIdScan} onValueChange={(v) => set({ requireIdScan: v })} />
          <Toggle
            label={t('onboarding.policy.photo')}
            description={t('onboarding.policy.photoSub')}
            value={p.photoPolicy !== 'off'}
            onValueChange={(v) => set({ photoPolicy: v ? 'optional' : 'off' })}
          />
          {p.photoPolicy !== 'off' ? (
            <Toggle
              label={t('onboarding.policy.photoRequired')}
              description={t('onboarding.policy.photoRequiredSub')}
              value={p.photoPolicy === 'required'}
              onValueChange={(v) => set({ photoPolicy: v ? 'required' : 'optional' })}
            />
          ) : null}
          <Toggle label={t('onboarding.policy.approval')} description={t('onboarding.policy.approvalSub')} value={p.hostApproval} onValueChange={(v) => set({ hostApproval: v })} />
          <Toggle label={t('onboarding.policy.consent')} description={t('onboarding.policy.consentSub')} value={p.consent} onValueChange={(v) => set({ consent: v })} />
        </View>
      </Card>
      <Text variant="label">{t('onboarding.retention')}</Text>
      <View style={styles.wrap} accessibilityRole="radiogroup">
        {retentions.map((days) => (
          <Chip key={days} label={t('onboarding.days', { count: days })} selected={p.retentionDays === days} onPress={() => set({ retentionDays: days })} />
        ))}
      </View>
      <Banner tone="info" text={t('onboarding.retentionNote')} />
      <Checkbox label={t('onboarding.terms')} checked={draft.terms} onChange={(terms) => update({ terms })} />
      {errors.terms ? <Banner text={errors.terms} /> : null}
    </>
  );
}

function DoneView({ org, firstName }: { org: MyOrganization; firstName: string }) {
  const rows = [
    { label: t('onboarding.doneCode'), value: org.code },
    { label: t('onboarding.doneSite'), value: org.sites[0]?.name ?? '' },
    { label: t('onboarding.doneRole'), value: t(`roles.${org.role}`) },
  ];
  return (
    <Screen testID="onboarding-done" footer={<Button label={t('onboarding.openDashboard')} onPress={() => router.replace('/home')} testID="onboarding-open" />}>
      <View style={styles.doneIcon}>
        <Icon name="check" size={36} color="white" strokeWidth={3} />
      </View>
      <Heading title={t('onboarding.doneTitle', { name: firstName })} body={t('onboarding.doneBody', { org: org.name })} />
      <Card>
        {rows.map((r) => (
          <View key={r.label} style={styles.doneRow}>
            <Text variant="bodySmall" color="muted">
              {r.label}
            </Text>
            <Text variant="bodyStrong">{r.value}</Text>
          </View>
        ))}
        <Text variant="caption" color="muted">
          {t('onboarding.doneCodeSub')}
        </Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  progressRow: { gap: spacing.sm },
  bars: { flexDirection: 'row', gap: spacing.xs },
  bar: { flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.border },
  barOn: { backgroundColor: colors.primary },
  heading: { gap: spacing.xs },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  segment: { flexDirection: 'row', gap: spacing.sm },
  cardRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  avatarPick: { borderRadius: 30, padding: 3, borderWidth: 2, borderColor: 'transparent' },
  avatarPicked: { borderColor: colors.primary },
  toggles: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, gap: spacing.xs },
  doneIcon: { width: 72, height: 72, borderRadius: radius.cardLarge, backgroundColor: colors.success, alignItems: 'center', justifyContent: 'center', marginTop: spacing.xxl },
  doneRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing.sm },
});
