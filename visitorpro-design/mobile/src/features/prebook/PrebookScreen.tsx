import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { api, friendlyMessage, newIdempotencyKey } from '@/api';
import type { Host, InviteResponse, ShareMessage } from '@/api/schema';
import { FormInput } from '@/components/form/FormInput';
import { Banner, Button, Chip, ErrorState, LoadingState, Screen, Text, useToast } from '@/components/ui';
import { useOrgPlaybook } from '@/features/playbooks/useOrgPlaybook';
import { t } from '@/i18n';
import { useIsOffline } from '@/lib/network';
import { openShare } from '@/lib/shareMessage';
import { useActiveOrg, useSessionStore } from '@/store/session';
import { spacing } from '@/theme';

import { channelLabel } from '../passes/format';
import { passesKey } from '../passes/queries';
import { PassView } from '../visitors/register/PassView';
import { useHosts, visitsKey } from '../visitors/queries';
import { bookingDays, CHANNELS, dayKey, dayLabel, parseDayKey, prebookSchema, slotToIso, timeSlots, type PrebookForm } from './rules';

const close = () => (router.canGoBack() ? router.back() : router.replace('/home'));

/** UC-06 and FR-10: book a visitor for a day and time; the invite carries the QR pass and one-time code. */
export function PrebookScreen() {
  const hosts = useHosts();
  if (hosts.data) return <PrebookFlow hosts={hosts.data} />;
  return (
    <Screen title={t('prebook.title')} onBack={close} testID="prebook-screen">
      {hosts.error ? <ErrorState error={hosts.error} onRetry={() => void hosts.refetch()} /> : <LoadingState />}
    </Screen>
  );
}

function PrebookFlow({ hosts }: { hosts: Host[] }) {
  const org = useActiveOrg();
  const userId = useSessionStore((s) => s.user?.id ?? '');
  const toast = useToast();
  const offline = useIsOffline();
  const client = useQueryClient();
  const playbook = useOrgPlaybook();
  const purposes = org ? playbook.purposes : [];
  // The day list is fixed when the screen opens, so it does not shift while the form is filled in.
  const [now] = useState(() => new Date());
  const days = bookingDays(now);
  const [key, setKey] = useState(newIdempotencyKey);
  const [result, setResult] = useState<InviteResponse | null>(null);
  const sendShare = async (share: ShareMessage) => {
    if (!(await openShare(share))) toast.show(t('share.failed', { app: t(channelLabel[share.channel]) }), 'warning');
  };

  const form = useForm<PrebookForm>({
    resolver: zodResolver(prebookSchema),
    defaultValues: {
      name: '',
      phone: '',
      email: '',
      company: '',
      // Hosts usually book their own guests; a member who is not a host (a guard) picks one.
      hostId: hosts.some((h) => h.id === userId) ? userId : '',
      purpose: '',
      day: dayKey(days[0]!),
      time: '',
      channel: 'whatsapp',
    },
    mode: 'onTouched',
  });
  const values = useWatch({ control: form.control });
  const slots = timeSlots(parseDayKey(values.day ?? dayKey(days[0]!)), new Date());
  const errors = form.formState.errors;

  const send = useMutation({
    mutationFn: (v: PrebookForm) =>
      api.invites.create(
        {
          name: v.name.trim(),
          phone: v.phone,
          email: v.email || undefined,
          company: v.company || undefined,
          purpose: v.purpose,
          expectedAt: slotToIso(v.day, v.time),
          channel: v.channel,
          hostId: v.hostId,
        },
        { idempotencyKey: key },
      ),
    onSuccess: (r) => {
      setResult(r);
      // The server left WhatsApp or SMS to this phone: open it with the message filled in.
      if (r.share) void sendShare(r.share);
      void client.invalidateQueries({ queryKey: visitsKey(org?.id ?? null) });
      void client.invalidateQueries({ queryKey: passesKey(org?.id ?? null) });
    },
    onError: (e) => {
      // A fresh key for the next attempt: the server answered this one.
      setKey(newIdempotencyKey());
      toast.show(friendlyMessage(e), 'warning');
    },
  });

  if (result?.share) {
    const share = result.share;
    return (
      <PassView
        result={result}
        notice={
          <View style={styles.share}>
            <Banner tone="success" text={t('prebook.ready', { name: result.visit.visitor.name, channel: t(channelLabel[share.channel]) })} testID="prebook-ready" />
            <Button label={t(share.channel === 'whatsapp' ? 'share.whatsapp' : 'share.sms')} icon="share" onPress={() => void sendShare(share)} testID="prebook-share" />
          </View>
        }
        onDone={() => router.replace({ pathname: '/pass/[id]', params: { id: result.pass.id } })}
      />
    );
  }

  if (result) {
    const fellBack = result.deliveredVia !== form.getValues('channel');
    const notice = fellBack
      ? t('prebook.sentFallback', { from: t(channelLabel[form.getValues('channel')]), to: t(channelLabel[result.deliveredVia]) })
      : t('prebook.sent', { channel: t(channelLabel[result.deliveredVia]), name: result.visit.visitor.name });
    return (
      <PassView
        result={result}
        notice={<Banner tone={fellBack ? 'warning' : 'success'} text={notice} testID="prebook-sent" />}
        onDone={() => router.replace({ pathname: '/pass/[id]', params: { id: result.pass.id } })}
      />
    );
  }

  const pickDay = (d: string) => {
    form.setValue('day', d, { shouldValidate: true });
    // A time picked for another day may not exist on this one.
    if (!timeSlots(parseDayKey(d), new Date()).includes(form.getValues('time'))) form.setValue('time', '');
  };

  return (
    <Screen
      title={t('prebook.title')}
      onBack={close}
      offlineMessage={t('prebook.offline')}
      footer={<Button label={t('prebook.send')} icon="mail" loading={send.isPending} disabled={offline} onPress={() => void form.handleSubmit((v) => send.mutate(v))()} testID="prebook-send" />}
      testID="prebook-screen"
    >
      <View style={styles.section}>
        <Text variant="label">{t('prebook.visitor')}</Text>
        <FormInput control={form.control} name="name" label={t('register.name')} autoCapitalize="words" testID="prebook-name" />
        <FormInput control={form.control} name="phone" label={t('register.phone')} keyboardType="phone-pad" placeholder="+92 300 1234567" testID="prebook-phone" />
        <FormInput control={form.control} name="company" label={t('register.company')} testID="prebook-company" />
      </View>

      <View style={styles.section}>
        <Text variant="label">{t('register.host')}</Text>
        <View style={styles.chips}>
          {hosts.map((h) => (
            <Chip key={h.id} label={h.name} shape="pill" selected={values.hostId === h.id} onPress={() => form.setValue('hostId', h.id, { shouldValidate: true })} />
          ))}
        </View>
        {errors.hostId ? <Text variant="caption" color="danger">{errors.hostId.message}</Text> : null}
        <Text variant="label">{t('register.purpose')}</Text>
        <View style={styles.chips}>
          {purposes.map((p) => (
            <Chip key={p} label={p} shape="pill" selected={values.purpose === p} onPress={() => form.setValue('purpose', p, { shouldValidate: true })} />
          ))}
        </View>
        {errors.purpose ? <Text variant="caption" color="danger">{errors.purpose.message}</Text> : null}
      </View>

      <View style={styles.section}>
        <Text variant="label">{t('prebook.day')}</Text>
        <View style={styles.chips} testID="prebook-days">
          {days.map((d) => (
            <Chip key={dayKey(d)} label={dayLabel(d, now)} selected={values.day === dayKey(d)} onPress={() => pickDay(dayKey(d))} />
          ))}
        </View>
        <Text variant="label">{t('prebook.time')}</Text>
        {slots.length ? (
          <View style={styles.chips} testID="prebook-times">
            {slots.map((s) => (
              <Chip key={s} label={s} selected={values.time === s} onPress={() => form.setValue('time', s, { shouldValidate: true })} />
            ))}
          </View>
        ) : (
          <Text variant="bodySmall" color="muted">
            {t('prebook.noSlots')}
          </Text>
        )}
        {errors.time ? <Text variant="caption" color="danger">{errors.time.message}</Text> : null}
      </View>

      <View style={styles.section}>
        <Text variant="label">{t('prebook.channel')}</Text>
        <View style={styles.chips} testID="prebook-channels">
          {CHANNELS.map((c) => (
            <Chip key={c} label={t(channelLabel[c])} selected={values.channel === c} onPress={() => form.setValue('channel', c, { shouldValidate: form.formState.isSubmitted })} />
          ))}
        </View>
        <FormInput
          control={form.control}
          name="email"
          label={values.channel === 'email' ? t('prebook.email') : `${t('prebook.email')} (${t('common.optional')})`}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          testID="prebook-email"
        />
        <Text variant="caption" color="muted">
          {t('prebook.channelHint')}
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md, marginBottom: spacing.xxl },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  share: { gap: spacing.md },
});
