import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useCanGoBack } from 'expo-router';
import { useForm } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { api, friendlyMessage, usingMockApi } from '@/api';
import { loadMockServer } from '@/api/mockServer';
import type { JoinRequest } from '@/api/schema';
import { FormInput } from '@/components/form/FormInput';
import { Avatar, Banner, Button, Card, EmptyState, Icon, QueryView, Screen, Text, type CardTone, type IconName } from '@/components/ui';
import { reloadOrgs } from '@/features/auth/session';
import { joinSchema, type JoinValues } from '@/features/auth/forms';
import { t } from '@/i18n';
import { useIsOffline } from '@/lib/network';
import { useSessionStore } from '@/store/session';
import { spacing } from '@/theme';

/** How often a pending request is checked while this screen is open. */
export const JOIN_POLL_MS = 4000;

const look: Record<JoinRequest['status'], { tone: CardTone; icon: IconName; color: 'warning' | 'success' | 'danger' }> = {
  pending: { tone: 'warning', icon: 'clock', color: 'warning' },
  approved: { tone: 'success', icon: 'check', color: 'success' },
  declined: { tone: 'danger', icon: 'close', color: 'danger' },
};

export function JoinScreen() {
  const canGoBack = useCanGoBack();
  const offline = useIsOffline();
  const userId = useSessionStore((s) => s.user?.id);
  const hasOrgs = useSessionStore((s) => s.orgs.length > 0);
  const queryClient = useQueryClient();
  const requestsKey = ['join-requests', userId];

  const requests = useQuery({
    queryKey: requestsKey,
    queryFn: () => api.orgs.myJoinRequests(),
    refetchInterval: (q) => (q.state.data?.some((r) => r.status === 'pending') ? JOIN_POLL_MS : false),
  });
  const { control, handleSubmit, reset } = useForm<JoinValues>({ resolver: zodResolver(joinSchema), defaultValues: { code: '' } });
  const join = useMutation({
    mutationFn: (v: JoinValues) => api.orgs.join({ code: v.code }),
    onSuccess: () => {
      reset({ code: '' });
      return queryClient.invalidateQueries({ queryKey: requestsKey });
    },
  });
  const open = useMutation({
    mutationFn: async (orgId: string) => {
      await reloadOrgs(orgId);
    },
    onSuccess: () => router.replace('/home'),
  });

  const latest = requests.data?.[0];
  const waiting = latest?.status === 'pending';
  const submit = () => void handleSubmit((v) => join.mutate(v))();

  const decide = async (id: string, decision: 'approve' | 'decline') => {
    loadMockServer().mockDecideJoinRequest(id, decision);
    await requests.refetch();
  };

  return (
    <Screen testID="join-screen" title={t('join.title')} onBack={canGoBack ? () => router.back() : undefined} offlineMessage={t('states.offlineForm')}>
      <Text variant="body" color="muted">
        {t('join.body')}
      </Text>
      {!waiting ? (
        <View style={styles.form}>
          {join.error ? <Banner text={friendlyMessage(join.error)} testID="join-error" /> : null}
          <FormInput
            control={control}
            name="code"
            label={t('join.code')}
            placeholder={t('join.codePlaceholder')}
            autoCapitalize="characters"
            autoCorrect={false}
            icon="key"
            testID="join-code"
            onSubmitEditing={submit}
          />
          <Button label={t('join.submit')} loading={join.isPending} disabled={offline || join.isPending} onPress={submit} testID="join-submit" />
        </View>
      ) : null}

      <QueryView
        query={requests}
        isEmpty={(list) => list.length === 0}
        empty={<EmptyState icon="building" title={t('join.noRequests')} body={t('join.noRequestsBody')} />}
      >
        {(list) => (
          <View style={styles.list}>
            {list.map((r, i) => (
              <RequestCard
                key={r.id}
                request={r}
                highlight={i === 0}
                opening={open.isPending}
                onOpen={() => open.mutate(r.orgId)}
                onDecide={usingMockApi && r.status === 'pending' ? (d) => void decide(r.id, d) : undefined}
              />
            ))}
          </View>
        )}
      </QueryView>
      {open.error ? <Banner text={friendlyMessage(open.error)} /> : null}
      {!hasOrgs && latest?.status !== 'approved' ? (
        <Button label={t('join.createInstead')} variant="line" onPress={() => router.replace('/onboarding')} />
      ) : null}
    </Screen>
  );
}

type RequestCardProps = {
  request: JoinRequest;
  highlight: boolean;
  opening: boolean;
  onOpen: () => void;
  onDecide?: (decision: 'approve' | 'decline') => void;
};

function RequestCard({ request: r, highlight, opening, onOpen, onDecide }: RequestCardProps) {
  const l = look[r.status];
  const title =
    r.status === 'pending' ? t('join.pendingTitle', { org: r.orgName }) : r.status === 'approved' ? t('join.approvedTitle', { org: r.orgName }) : t('join.declinedTitle', { org: r.orgName });
  const body = r.status === 'pending' ? t('join.pendingBody') : r.status === 'approved' ? t('join.approvedBody') : t('join.declinedBody');
  return (
    <Card tone={highlight ? l.tone : 'default'}>
      <View style={styles.cardBody} testID={`join-request-${r.status}`}>
        <View style={styles.row}>
          <Avatar name={r.orgName} size={44} square />
          <View style={styles.flex}>
            <Text variant="bodyStrong">{highlight ? title : r.orgName}</Text>
            <View style={styles.row}>
              <Icon name={l.icon} size={16} color={l.color} />
              <Text variant="caption" color={l.color}>
                {t(`join.status.${r.status}`)}
              </Text>
            </View>
          </View>
        </View>
        {highlight ? (
          <Text variant="bodySmall" color="inkSoft">
            {body}
          </Text>
        ) : null}
        {highlight && r.status === 'approved' ? <Button label={t('join.open', { org: r.orgName })} loading={opening} onPress={onOpen} testID="join-open" /> : null}
        {onDecide ? (
          <View style={styles.dev}>
            <Text variant="micro" color="muted">
              {t('join.devTitle')}
            </Text>
            <View style={styles.row}>
              <Button label={t('join.devApprove')} variant="soft" size="medium" fullWidth={false} onPress={() => onDecide('approve')} testID="dev-approve" />
              <Button label={t('join.devDecline')} variant="line" size="medium" fullWidth={false} onPress={() => onDecide('decline')} testID="dev-decline" />
            </View>
          </View>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.md },
  list: { gap: spacing.md },
  cardBody: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  flex: { flex: 1, gap: spacing.xxs },
  dev: { gap: spacing.xs },
});
