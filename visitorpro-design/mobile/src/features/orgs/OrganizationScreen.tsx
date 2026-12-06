import { useMutation } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { api } from '@/api';
import { friendlyMessage } from '@/api/errors';
import type { JoinRequest, MyOrganization, PhotoPolicy, Settings } from '@/api/schema';
import { Avatar, Button, Card, Chip, Icon, IconButton, NotAllowedState, QueryView, Screen, Text, useToast } from '@/components/ui';
import { getPlaybook, orgTypes, type OrgType } from '@/features/playbooks';
import { useUpdateSettings } from '@/features/settings/queries';
import { useDecideJoin, useJoinRequests, useMembers } from '@/features/team/queries';
import { useOrgSettings, useVisitCounts } from '@/features/visitors/queries';
import { t, type TranslationKey } from '@/i18n';
import { useIsOffline } from '@/lib/network';
import { can } from '@/lib/permissions';
import { useActiveOrg, useRole, useSessionStore } from '@/store/session';
import { colors, radius, spacing } from '@/theme';

import { END_OF_DAY_FIRST, END_OF_DAY_LAST, shiftEndOfDay, toMinutes } from './endOfDay';

const POLICIES: PhotoPolicy[] = ['off', 'optional', 'required'];
const POLICY_LABEL: Record<PhotoPolicy, TranslationKey> = { off: 'org.photo.off', optional: 'org.photo.optional', required: 'org.photo.required' };
const POLICY_NOTE: Record<PhotoPolicy, TranslationKey> = { off: 'org.photoNote.off', optional: 'org.photoNote.optional', required: 'org.photoNote.required' };

/** Replaces fields of the active organization in the session (name, type, join code). */
function patchActiveOrg(patch: Partial<MyOrganization>) {
  useSessionStore.setState((st) => ({ orgs: st.orgs.map((o) => (o.id === st.orgId ? { ...o, ...patch } : o)) }));
}

/**
 * Organization (admin), the canvas ORGANIZATION screen: the organization card with its counts, the
 * type of place (which picks the playbook), the photo policy for vehicle and equipment passes, the
 * end of the working day, the join code, people waiting to join, and the sites. Every change is
 * written to the audit log by the server; changes need a connection.
 */
export function OrganizationScreen() {
  const role = useRole();
  const org = useActiveOrg();
  const settings = useOrgSettings();
  const allowed = !!role && can(role, 'org.manage');
  return (
    <Screen title={t('org.title')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/profile'))} offlineMessage={t('org.offline')} testID="org-screen">
      {!allowed || !org ? (
        <NotAllowedState />
      ) : (
        <>
          <HeadCard org={org} />
          {can(role, 'members.manage') ? (
            <View style={styles.row}>
              <View style={styles.flex}>
                <Button label={t('org.addMember')} icon="plus" onPress={() => router.push({ pathname: '/team', params: { add: '1' } })} testID="org-add-member" />
              </View>
              <View style={styles.flex}>
                <Button label={t('org.allMembers')} icon="users" variant="soft" onPress={() => router.push('/team')} testID="org-all-members" />
              </View>
            </View>
          ) : null}
          <TypeCard org={org} />
          <QueryView query={settings}>{(s) => <PolicyCards settings={s} />}</QueryView>
          <JoinCodeCard org={org} />
          {can(role, 'members.manage') ? <JoinRequests /> : null}
          <Text variant="headline">{t('org.sitesTitle')}</Text>
          <Card padded={false} testID="org-sites">
            {org.sites.map((x, i) => (
              <View key={x.id} style={[styles.site, i > 0 && styles.divider]}>
                <View style={styles.siteIcon}>
                  <Icon name="building" size={20} color="primaryDark" />
                </View>
                <Text variant="bodyStrong">{x.name}</Text>
              </View>
            ))}
          </Card>
          <View style={styles.note}>
            <Icon name="lock" size={18} color="muted" />
            <Text variant="caption" color="muted" style={styles.flex}>
              {t('org.isolation')}
            </Text>
          </View>
        </>
      )}
    </Screen>
  );
}

function HeadCard({ org }: { org: MyOrganization }) {
  const members = useMembers(true);
  const visits = useVisitCounts('');
  const playbook = getPlaybook(org.type);
  const stats: [string, string, string][] = [
    ['members', members.data ? String(members.data.items.length) : '–', t('org.stat.members')],
    ['sites', String(org.sites.length), t('org.stat.sites')],
    ['visits', visits.data ? String(visits.data.all) : '–', t('org.stat.visits')],
  ];
  return (
    <Card testID="org-head">
      <View style={styles.head}>
        <Avatar name={org.name} size={64} square color={playbook.color} />
        <View style={styles.flex}>
          <Text variant="title">{org.name}</Text>
          <Text variant="bodySmall" color="muted">
            {`${playbook.label} · ${org.code}`}
          </Text>
        </View>
      </View>
      <View style={styles.stats}>
        {stats.map(([key, value, label]) => (
          <View key={key} style={styles.stat} accessible accessibilityLabel={`${value} ${label}`} testID={`org-stat-${key}`}>
            <Text variant="title" color="primaryDark">
              {value}
            </Text>
            <Text variant="caption" color="muted">
              {label}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

/** Type of place: the playbook (scenarios, rules, purposes) follows it at once. */
function TypeCard({ org }: { org: MyOrganization }) {
  const toast = useToast();
  const offline = useIsOffline();
  const update = useMutation({
    mutationFn: (type: OrgType) => api.orgs.update(org.id, { type }),
    onSuccess: (next) => {
      patchActiveOrg({ type: next.type });
      toast.show(t('org.typeSaved', { type: getPlaybook(next.type).label }), 'success');
    },
    onError: (e) => toast.show(friendlyMessage(e), 'warning'),
  });
  const pick = (type: OrgType) => {
    if (type === org.type || update.isPending) return;
    if (offline) return void toast.show(t('org.offline'), 'warning');
    update.mutate(type);
  };
  return (
    <Card testID="org-type">
      <Text variant="bodyStrong">{t('org.typeTitle')}</Text>
      <Text variant="caption" color="muted">
        {getPlaybook(org.type).tagline}
      </Text>
      <View style={styles.wrap}>
        {orgTypes.map((type) => (
          <Chip key={type} label={getPlaybook(type).label} selected={org.type === type} onPress={() => pick(type)} />
        ))}
      </View>
    </Card>
  );
}

/** The join code people type to ask to join; a new code stops the old one working. */
function JoinCodeCard({ org }: { org: MyOrganization }) {
  const toast = useToast();
  const offline = useIsOffline();
  const renew = useMutation({
    mutationFn: () => api.orgs.newJoinCode(org.id),
    onSuccess: ({ code }) => {
      patchActiveOrg({ code });
      toast.show(t('org.codeNew', { code }), 'success');
    },
    onError: (e) => toast.show(friendlyMessage(e), 'warning'),
  });
  const copy = async () => {
    await Clipboard.setStringAsync(org.code);
    toast.show(t('org.codeCopied', { code: org.code }), 'success');
  };
  return (
    <Card testID="org-join-code">
      <Text variant="bodyStrong">{t('org.joinCode')}</Text>
      <View style={styles.codeRow}>
        <Text variant="display" color="primaryDark" style={styles.flex} testID="org-code">
          {org.code}
        </Text>
        <IconButton icon="copy" label={t('org.copyCode')} onPress={() => void copy()} testID="org-copy-code" />
        <IconButton icon="refresh" label={t('org.newCode')} onPress={() => (offline ? toast.show(t('org.offline'), 'warning') : renew.mutate())} testID="org-new-code" />
      </View>
      <Text variant="caption" color="muted">
        {t('org.joinCodeNote')}
      </Text>
    </Card>
  );
}

/** People who used the join code (FR-05). Nobody gets in until an admin approves. */
function JoinRequests() {
  const list = useJoinRequests(true);
  const decide = useDecideJoin();
  const toast = useToast();
  const offline = useIsOffline();
  const act = (j: JoinRequest, decision: 'approve' | 'decline') => {
    if (offline) return void toast.show(t('org.offline'), 'warning');
    decide.mutate(
      { requestId: j.id, input: decision === 'approve' ? { decision, role: 'staff' } : { decision } },
      {
        onSuccess: () => toast.show(t(decision === 'approve' ? 'org.joinApproved' : 'org.joinDeclined', { name: j.name }), 'success'),
        onError: (e) => toast.show(friendlyMessage(e), 'warning'),
      },
    );
  };
  return (
    <QueryView query={list}>
      {(page) => (
        <View style={styles.gap} testID="org-join-requests">
          <Text variant="headline">{t('org.joinRequests', { count: page.items.length })}</Text>
          {page.items.length === 0 ? (
            <Card>
              <Text variant="bodySmall" color="muted">
                {t('org.joinNone')}
              </Text>
            </Card>
          ) : (
            page.items.map((j) => (
              <Card key={j.id} testID={`org-join-${j.username}`}>
                <View style={styles.head}>
                  <Avatar name={j.name} size={44} />
                  <View style={styles.flex}>
                    <Text variant="bodyStrong">{j.name}</Text>
                    <Text variant="caption" color="muted">
                      {t('org.joinUsedCode', { username: j.username })}
                    </Text>
                  </View>
                </View>
                <View style={[styles.row, styles.top]}>
                  <View style={styles.flex}>
                    <Button label={t('org.joinDecline')} variant="line" size="medium" onPress={() => act(j, 'decline')} testID={`org-join-decline-${j.username}`} />
                  </View>
                  <View style={styles.flex}>
                    <Button label={t('org.joinApprove')} size="medium" loading={decide.isPending} onPress={() => act(j, 'approve')} testID={`org-join-approve-${j.username}`} />
                  </View>
                </View>
              </Card>
            ))
          )}
        </View>
      )}
    </QueryView>
  );
}

function PolicyCards({ settings }: { settings: Settings }) {
  const toast = useToast();
  const offline = useIsOffline();
  const saving = useUpdateSettings();
  const update = {
    mutate: (patch: Partial<Settings>, opts: { onSuccess: () => void }) => {
      if (offline) return void toast.show(t('org.offline'), 'warning');
      saving.mutate(patch, { onSuccess: opts.onSuccess, onError: (e) => toast.show(friendlyMessage(e), 'warning') });
    },
  };

  const setPolicy = (p: PhotoPolicy) => {
    if (p === settings.photoPolicy) return;
    update.mutate({ photoPolicy: p }, { onSuccess: () => toast.show(t('org.photoSaved', { policy: t(POLICY_LABEL[p]).toLowerCase() }), 'success') });
  };
  const setEndOfDay = (time: string) => {
    update.mutate({ endOfDay: time }, { onSuccess: () => toast.show(t('org.endOfDaySaved', { time }), 'success') });
  };

  const minutes = toMinutes(settings.endOfDay);
  const canEarlier = minutes > END_OF_DAY_FIRST;
  const canLater = minutes < END_OF_DAY_LAST;

  return (
    <>
      <Card testID="org-photo-policy">
        <Text variant="bodyStrong">{t('org.photoTitle')}</Text>
        <Text variant="caption" color="muted" testID="org-photo-note">
          {t(POLICY_NOTE[settings.photoPolicy])}
        </Text>
        <View style={styles.chips}>
          {POLICIES.map((p) => (
            <View key={p} style={styles.flex}>
              <Chip label={t(POLICY_LABEL[p])} selected={settings.photoPolicy === p} onPress={() => setPolicy(p)} />
            </View>
          ))}
        </View>
      </Card>
      <Card testID="org-end-of-day">
        <View style={styles.row}>
          <View style={styles.flex}>
            <Text variant="bodyStrong">{t('org.endOfDay')}</Text>
            <Text variant="caption" color="muted">
              {t('org.endOfDaySub')}
            </Text>
            <Text variant="label" color="primaryDark" testID="org-end-of-day-value">
              {t('org.endOfDayLabel', { time: settings.endOfDay })}
            </Text>
          </View>
          {canEarlier ? <IconButton icon="minus" label={t('org.earlier')} onPress={() => setEndOfDay(shiftEndOfDay(settings.endOfDay, -1))} testID="org-end-of-day-earlier" /> : null}
          {canLater ? <IconButton icon="plus" label={t('org.later')} onPress={() => setEndOfDay(shiftEndOfDay(settings.endOfDay, 1))} testID="org-end-of-day-later" /> : null}
        </View>
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: spacing.sm },
  top: { marginTop: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  chips: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stats: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  stat: { flex: 1, alignItems: 'center', backgroundColor: colors.bg, borderRadius: radius.chipRect, paddingVertical: spacing.sm },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginVertical: spacing.sm },
  site: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  siteIcon: { width: 40, height: 40, borderRadius: radius.chipRect, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  note: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
});
