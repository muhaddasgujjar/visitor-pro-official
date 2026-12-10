import { useMutation } from '@tanstack/react-query';
import { router, useCanGoBack } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { api, friendlyMessage } from '@/api';
import { Avatar, Banner, Button, Card, Icon, Screen, Text, useToast, type IconName } from '@/components/ui';
import { avatarTints } from '@/components/ui/Avatar';
import { signOut } from '@/features/auth/session';
import { OrgSwitcherSheet } from '@/features/orgs/OrgSwitcherSheet';
import { useMyQueue } from '@/offline/queue';
import { getPlaybook } from '@/features/playbooks';
import { t, type TranslationKey } from '@/i18n';
import { googleIdToken } from '@/lib/googleSignIn';
import { actions, can, grantFor, type Action } from '@/lib/permissions';
import { useActiveOrg, useSessionStore } from '@/store/session';
import { colors, spacing, touchTarget } from '@/theme';

import { SignOutSheet } from './SignOutSheet';

type SecurityLink = { key: string; label: TranslationKey; icon: IconName; requires: Action; href: '/requests' | '/watchlist' | '/emergency' | '/organization' | '/equipment' | '/audit' | '/settings' };
const SECURITY_LINKS: SecurityLink[] = [
  { key: 'requests', label: 'profile.requests', icon: 'mail', requires: 'request.decide', href: '/requests' },
  { key: 'watchlist', label: 'profile.watchlist', icon: 'shield', requires: 'watchlist.edit', href: '/watchlist' },
  { key: 'emergency', label: 'profile.emergency', icon: 'siren', requires: 'emergency.start', href: '/emergency' },
  { key: 'equipment', label: 'profile.equipment', icon: 'truck', requires: 'equipment.create', href: '/equipment' },
  { key: 'organization', label: 'profile.organization', icon: 'building', requires: 'org.manage', href: '/organization' },
  { key: 'settings', label: 'profile.settings', icon: 'key', requires: 'org.manage', href: '/settings' },
  { key: 'audit', label: 'profile.audit', icon: 'list', requires: 'audit.read', href: '/audit' },
];

export function ProfileScreen() {
  const canGoBack = useCanGoBack();
  const user = useSessionStore((s) => s.user);
  const restoredOffline = useSessionStore((s) => s.restoredOffline);
  const org = useActiveOrg();
  const [switcher, setSwitcher] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const unsynced = useMyQueue().length;
  const toast = useToast();
  // Connect Google to this account, so it can sign in with Google (POST /me/google).
  const connectGoogle = useMutation({
    mutationFn: async () => {
      const res = await googleIdToken();
      if (!res.ok) {
        if (res.reason !== 'cancelled') {
          toast.show(t(res.reason === 'expo_go' ? 'google.expoGo' : res.reason === 'not_configured' ? 'google.notConfigured' : res.reason === 'play_services' ? 'google.playServices' : 'google.failed'), 'warning');
        }
        return false;
      }
      await api.me.connectGoogle({ idToken: res.idToken });
      return true;
    },
    onSuccess: (done) => {
      if (done) toast.show(t('google.connected'), 'success');
    },
    onError: (e) => toast.show(friendlyMessage(e), 'warning'),
  });
  if (!user) return null;
  // Items still waiting on this phone: say so before signing out.
  const logout = () => (unsynced > 0 ? setConfirmSignOut(true) : void signOut());

  const details: { label: string; value: string | null }[] = [
    { label: t('profile.username'), value: user.username },
    { label: t('profile.email'), value: user.email },
    { label: t('profile.phone'), value: user.phone },
    { label: t('profile.jobTitle'), value: user.title },
  ];
  // "What you can do" is read from the permission map, never from the role name.
  const abilities = org
    ? actions.flatMap((a) => {
        const grant = grantFor(org.role, a);
        if (grant === 'none') return [];
        return [t((grant === 'own' ? `action.${a}.own` : `action.${a}`) as TranslationKey)];
      })
    : [];

  // Security screens the role may open, from the permission map.
  const security = org ? SECURITY_LINKS.filter((l) => can(org.role, l.requires)) : [];

  return (
    <Screen
      tabBarInset
      title={t('profile.title')}
      onBack={canGoBack ? () => router.back() : undefined}
      testID="profile-screen"
    >
      {restoredOffline ? <Banner tone="warning" icon="wifiOff" text={t('profile.offlineNote')} /> : null}
      <View style={styles.me}>
        <Avatar name={user.name} size={64} color={user.avatarPreset !== null ? avatarTints[user.avatarPreset] : undefined} />
        <View style={styles.flex}>
          <Text variant="title">{user.name}</Text>
          <Text variant="bodySmall" color="muted">
            {user.email}
          </Text>
          {org ? (
            <Text variant="label" color="primaryDark">
              {t(`roles.${org.role}`)}
            </Text>
          ) : null}
        </View>
      </View>

      <Text variant="label" color="muted">
        {t('profile.details')}
      </Text>
      <Card>
        {details.map((d) => (
          <View key={d.label} style={styles.detail}>
            <Text variant="bodySmall" color="muted">
              {d.label}
            </Text>
            <Text variant="bodyStrong" color={d.value ? 'ink' : 'muted'}>
              {d.value || t('profile.notSet')}
            </Text>
          </View>
        ))}
      </Card>

      {org ? (
        <Card tone="primary" onPress={() => setSwitcher(true)} accessibilityLabel={t('switcher.open')} testID="profile-org">
          <View style={styles.row}>
            <Avatar name={org.name} size={42} square color={getPlaybook(org.type).color} />
            <View style={styles.flex}>
              <Text variant="bodyStrong">{org.name}</Text>
              <Text variant="caption" color="muted">
                {t('profile.orgCard')}
              </Text>
            </View>
            <Icon name="chevronRight" color="muted" />
          </View>
        </Card>
      ) : null}

      {abilities.length ? (
        <>
          <Text variant="label" color="muted">
            {t('profile.can')}
          </Text>
          <Card testID="profile-abilities">
            {abilities.map((a) => (
              <View key={a} style={styles.ability}>
                <Icon name="check" size={18} color="success" strokeWidth={3} />
                <Text variant="bodySmall" style={styles.flex}>
                  {a}
                </Text>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {security.length ? (
        <>
          <Text variant="label" color="muted">
            {t('profile.security')}
          </Text>
          <Card padded={false} testID="profile-security">
            {security.map((r) => (
              <Row key={r.key} icon={r.icon} label={t(r.label)} onPress={() => router.push(r.href)} testID={`profile-${r.key}`} />
            ))}
          </Card>
        </>
      ) : null}

      <Text variant="label" color="muted">
        {t('profile.account')}
      </Text>
      <Card padded={false}>
        <Row icon="lock" label={t('profile.changePassword')} onPress={() => router.push('/change-password')} testID="profile-password" />
        <Row icon="key" label={t('google.connect')} value={connectGoogle.isPending ? t('common.loading') : undefined} onPress={() => connectGoogle.mutate()} testID="profile-google" />
        <Row icon="globe" label={t('profile.language')} value={t('profile.languageValue')} />
        <Row icon="search" label={t('profile.gallery')} onPress={() => router.push('/gallery')} />
      </Card>
      <Button label={t('profile.logout')} variant="line" icon="logout" onPress={logout} style={styles.logout} testID="profile-logout" />
      <SignOutSheet visible={confirmSignOut} onClose={() => setConfirmSignOut(false)} />
      <OrgSwitcherSheet visible={switcher} onClose={() => setSwitcher(false)} />
    </Screen>
  );
}

function Row({ icon, label, value, onPress, testID }: { icon: IconName; label: string; value?: string; onPress?: () => void; testID?: string }) {
  return (
    <Pressable accessibilityRole={onPress ? 'button' : 'text'} onPress={onPress} disabled={!onPress} style={styles.menuRow} testID={testID}>
      <Icon name={icon} size={20} color="primaryDark" />
      <Text variant="bodyStrong" style={styles.flex}>
        {label}
      </Text>
      {value ? (
        <Text variant="bodySmall" color="muted">
          {value}
        </Text>
      ) : null}
      {onPress ? <Icon name="chevronRight" size={18} color="muted" /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  me: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  detail: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md, paddingVertical: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  ability: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget + 12, paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border },
  logout: { borderColor: '#F6C9C4' },
});
