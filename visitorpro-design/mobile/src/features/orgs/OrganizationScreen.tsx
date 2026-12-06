import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { api } from '@/api';
import { friendlyMessage } from '@/api/errors';
import type { PhotoPolicy, Settings } from '@/api/schema';
import { Avatar, Card, Chip, IconButton, NotAllowedState, OfflineBanner, QueryView, Screen, Text, useToast } from '@/components/ui';
import { getPlaybook } from '@/features/playbooks';
import { useOrgSettings } from '@/features/visitors/queries';
import { t, type TranslationKey } from '@/i18n';
import { orgKey } from '@/lib/queryClient';
import { can } from '@/lib/permissions';
import { useActiveOrg, useRole, useSessionStore } from '@/store/session';
import { spacing } from '@/theme';

import { END_OF_DAY_FIRST, END_OF_DAY_LAST, shiftEndOfDay, toMinutes } from './endOfDay';

const POLICIES: PhotoPolicy[] = ['off', 'optional', 'required'];
const POLICY_LABEL: Record<PhotoPolicy, TranslationKey> = { off: 'org.photo.off', optional: 'org.photo.optional', required: 'org.photo.required' };
const POLICY_NOTE: Record<PhotoPolicy, TranslationKey> = { off: 'org.photoNote.off', optional: 'org.photoNote.optional', required: 'org.photoNote.required' };

/**
 * Organization (admin): the organization card, the photo policy for vehicle and equipment passes
 * (Off, Optional, Required) and the end-of-day time that flags equipment still out. Each change is
 * written to the audit log by the server. Team, sites and retention are Milestone 7.
 */
export function OrganizationScreen() {
  const role = useRole();
  const org = useActiveOrg();
  const settings = useOrgSettings();
  const allowed = !!role && can(role, 'org.manage');
  return (
    <Screen title={t('org.title')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/profile'))} testID="org-screen">
      <OfflineBanner />
      {!allowed || !org ? (
        <NotAllowedState />
      ) : (
        <>
          <Card style={styles.head}>
            <Avatar name={org.name} size={64} square color={getPlaybook(org.type).color} />
            <View style={styles.flex}>
              <Text variant="title">{org.name}</Text>
              <Text variant="bodySmall" color="muted">
                {`${getPlaybook(org.type).label} · ${t('org.code', { code: org.code })}`}
              </Text>
              <Text variant="caption" color="muted">
                {`${t('org.sites')}: ${org.sites.map((s) => s.name).join(', ')}`}
              </Text>
            </View>
          </Card>
          <QueryView query={settings}>{(s) => <PolicyCards settings={s} />}</QueryView>
        </>
      )}
    </Screen>
  );
}

function PolicyCards({ settings }: { settings: Settings }) {
  const orgId = useSessionStore((s) => s.orgId);
  const client = useQueryClient();
  const toast = useToast();
  const update = useMutation({
    mutationFn: (patch: Partial<Settings>) => api.settings.update(patch),
    onSuccess: (next) => {
      client.setQueryData(orgKey(orgId, 'settings'), next);
      // The photo policy is also on the organization record the session keeps.
      useSessionStore.setState((st) => ({ orgs: st.orgs.map((o) => (o.id === orgId ? { ...o, photoPolicy: next.photoPolicy } : o)) }));
    },
    onError: (e) => toast.show(friendlyMessage(e), 'warning'),
  });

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
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  chips: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
