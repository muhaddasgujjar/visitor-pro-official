import { zodResolver } from '@hookform/resolvers/zod';
import { router, useCanGoBack } from 'expo-router';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { friendlyMessage } from '@/api/errors';
import type { VisitorRequest } from '@/api/schema';
import { Avatar, Button, Card, Chip, EmptyState, Icon, Input, NotAllowedState, QueryView, Screen, Sheet, Text, useToast } from '@/components/ui';
import { formatWhen } from '@/features/visitors/format';
import { t } from '@/i18n';
import { useIsOffline } from '@/lib/network';
import { can } from '@/lib/permissions';
import { useRole } from '@/store/session';
import { colors, radius, spacing } from '@/theme';

import { useDecide, useRequests } from './queries';
import { DECLINE_CHIPS, declineReason, declineSchema, type DeclineForm } from './rules';

/** Visitor requests from the visitor link, waiting for a host or admin (UC-08). */
export function RequestsScreen() {
  const canGoBack = useCanGoBack();
  const role = useRole();
  const allowed = !!role && can(role, 'request.decide');
  const list = useRequests(allowed);
  const decide = useDecide();
  const toast = useToast();
  const offline = useIsOffline();
  const [declining, setDeclining] = useState<VisitorRequest | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const approve = (r: VisitorRequest) => {
    if (offline) return toast.show(t('states.offlineForm'), 'warning');
    setBusyId(r.id);
    decide.mutate(
      { requestId: r.id, input: { decision: 'approve' } },
      {
        onSuccess: (d) => toast.show(t('requests.approvedToast', { name: d.visitorName }), 'success'),
        onError: (e) => toast.show(friendlyMessage(e), 'warning'),
        onSettled: () => setBusyId(null),
      },
    );
  };

  return (
    <Screen title={t('requests.title')} onBack={canGoBack ? () => router.back() : () => router.replace('/home')} testID="requests-screen">
      {!allowed ? (
        <NotAllowedState />
      ) : (
        <QueryView
          query={list}
          isEmpty={(p) => p.items.length === 0}
          empty={<EmptyState icon="mail" title={t('requests.empty')} body={t('requests.emptyBody')} />}
        >
          {(page) => (
            <View style={styles.list} testID="requests-list">
              <Text variant="bodySmall" color="muted">
                {t('requests.waiting', { count: page.items.filter((r) => r.status === 'pending').length })}
              </Text>
              {page.items.map((r) => (
                <RequestCard key={r.id} request={r} busy={busyId === r.id} onApprove={() => approve(r)} onDecline={() => (offline ? toast.show(t('states.offlineForm'), 'warning') : setDeclining(r))} />
              ))}
            </View>
          )}
        </QueryView>
      )}
      <DeclineSheet
        request={declining}
        onClose={() => setDeclining(null)}
        onDeclined={(name) => {
          setDeclining(null);
          toast.show(t('requests.declinedToast', { name }), 'success');
        }}
      />
    </Screen>
  );
}

function RequestCard({ request: r, busy, onApprove, onDecline }: { request: VisitorRequest; busy: boolean; onApprove: () => void; onDecline: () => void }) {
  return (
    <Card testID={`request-${r.id}`}>
      <View style={styles.top}>
        <Avatar name={r.visitorName} size={46} />
        <View style={styles.flex}>
          <Text variant="bodyStrong">{r.visitorName}</Text>
          <Text variant="caption" color="muted" numberOfLines={2}>
            {[r.company, r.purpose].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </View>
      <View style={styles.meta}>
        <View style={styles.metaItem}>
          <Icon name="user" size={16} color="muted" />
          <Text variant="caption" color="inkSoft">
            {t('requests.host', { name: r.hostName })}
          </Text>
        </View>
        <View style={styles.metaItem}>
          <Icon name="clock" size={16} color="muted" />
          <Text variant="caption" color="inkSoft">
            {formatWhen(r.expectedAt)}
          </Text>
        </View>
      </View>
      {r.status === 'pending' ? (
        <View style={styles.buttons}>
          <Button label={t('requests.decline')} variant="line" size="medium" style={styles.flex} disabled={busy} onPress={onDecline} testID={`request-decline-${r.id}`} />
          <Button label={t('requests.approve')} size="medium" style={styles.flex} loading={busy} onPress={onApprove} testID={`request-approve-${r.id}`} />
        </View>
      ) : (
        <View style={[styles.outcome, r.status === 'approved' ? styles.approved : styles.declined]} testID={`request-outcome-${r.id}`} accessibilityLiveRegion="polite">
          <Icon name={r.status === 'approved' ? 'check' : 'close'} size={18} color={r.status === 'approved' ? 'success' : 'danger'} />
          <Text variant="label" color={r.status === 'approved' ? 'success' : 'danger'} style={styles.flex}>
            {r.status === 'approved'
              ? t('requests.approvedLine', { name: r.decidedByName ?? '', pass: r.passNumber ?? '' })
              : t('requests.declinedLine', { name: r.decidedByName ?? '', reason: r.reason ?? '' })}
          </Text>
        </View>
      )}
    </Card>
  );
}

function DeclineSheet({ request, onClose, onDeclined }: { request: VisitorRequest | null; onClose: () => void; onDeclined: (name: string) => void }) {
  const decide = useDecide();
  const [schema] = useState(declineSchema);
  const form = useForm<DeclineForm>({ resolver: zodResolver(schema), defaultValues: { chip: null, note: '' } });
  const values = useWatch({ control: form.control });
  const errors = form.formState.errors;
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    form.reset();
    setError(null);
    onClose();
  };
  const submit = (v: DeclineForm) => {
    if (!request) return;
    setError(null);
    decide.mutate(
      { requestId: request.id, input: { decision: 'decline', reason: declineReason(v) } },
      {
        onSuccess: (d) => {
          form.reset();
          onDeclined(d.visitorName);
        },
        onError: (e) => setError(friendlyMessage(e)),
      },
    );
  };

  return (
    <Sheet visible={!!request} onClose={close} title={request ? t('requests.declineTitle', { name: request.visitorName }) : undefined}>
      <View style={styles.sheet} testID="decline-sheet">
        <Text variant="bodySmall" color="muted">
          {t('requests.declineBody')}
        </Text>
        <View style={styles.chips}>
          {DECLINE_CHIPS.map((c) => (
            <Chip key={c.key} label={t(c.label)} selected={values.chip === c.key} onPress={() => form.setValue('chip', c.key, { shouldValidate: form.formState.isSubmitted })} />
          ))}
        </View>
        {errors.chip?.message ? (
          <Text variant="caption" color="danger" testID="decline-error">
            {errors.chip.message}
          </Text>
        ) : null}
        <Input
          label={values.chip === 'other' ? t('requests.note') : t('requests.noteOptional')}
          value={values.note ?? ''}
          onChangeText={(v) => form.setValue('note', v, { shouldValidate: form.formState.isSubmitted })}
          placeholder={t('requests.notePlaceholder')}
          error={errors.note?.message}
          multiline
          testID="decline-note"
        />
        {error ? (
          <Text variant="caption" color="danger">
            {error}
          </Text>
        ) : null}
        <Button label={t('requests.declineConfirm')} variant="danger" loading={decide.isPending} onPress={() => void form.handleSubmit(submit)()} testID="decline-confirm" />
        <Button label={t('common.cancel')} variant="line" onPress={close} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  flex: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  meta: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg, marginTop: spacing.md },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  buttons: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  outcome: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.lg, borderRadius: radius.chipRect, padding: spacing.md },
  approved: { backgroundColor: colors.successSoft },
  declined: { backgroundColor: colors.dangerSoft },
  sheet: { gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
