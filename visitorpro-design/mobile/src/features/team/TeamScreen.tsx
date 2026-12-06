import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { friendlyMessage } from '@/api/errors';
import type { Member, MyOrganization } from '@/api/schema';
import { Avatar, Button, Card, Chip, EmptyState, IconButton, Input, QueryView, Screen, Sheet, Text, Toggle, useToast } from '@/components/ui';
import { t } from '@/i18n';
import { useIsOffline } from '@/lib/network';
import { can, roles, type Role } from '@/lib/permissions';
import { useActiveOrg, useRole, useSessionStore } from '@/store/session';
import { colors, radius, spacing } from '@/theme';

import { useAddMember, useMemberLookup, useMembers, useRemoveMember, useUpdateMember } from './queries';
import { countByRole, isUsername, memberChangeProblem, normalizeUsername, ROLE_BLURB, ROLE_LABEL, sortMembers, type MemberChange } from './rules';

/** "All sites" for a member who works at every site, or the site's name. */
export function siteLabel(org: Pick<MyOrganization, 'sites'>, siteId: string | null): string {
  if (!siteId) return t('team.allSites');
  return org.sites.find((s) => s.id === siteId)?.name ?? t('team.allSites');
}

/**
 * Team (admin, FR-05): who works in the organization, their role and site, and their access. Members
 * are added by username; access is switched off to pause someone without removing them. The last
 * admin cannot be demoted, switched off or removed.
 */
export function TeamScreen() {
  const role = useRole();
  const org = useActiveOrg();
  const allowed = !!role && can(role, 'members.manage');
  const members = useMembers(allowed);
  const params = useLocalSearchParams<{ add?: string }>();
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const offline = useIsOffline();
  // "Add member" on the Organization screen opens this tab with ?add=1 (the tab may already be mounted).
  const addOpen = adding || params.add === '1';
  const closeAdd = () => {
    setAdding(false);
    if (params.add) router.setParams({ add: undefined });
  };

  if (role && !allowed) return <Redirect href="/home" />;
  if (!org) return null;

  const items = members.data ? sortMembers(members.data.items) : [];
  const counts = countByRole(items);
  const open = items.find((m) => m.userId === selected) ?? null;

  return (
    <Screen tabBarInset testID="team-screen">
      <View style={styles.titleRow}>
        <View style={styles.flex}>
          <Text variant="display" accessibilityRole="header">
            {t('team.title')}
          </Text>
          <Text variant="bodySmall" color="muted">
            {org.name}
          </Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={t('team.add')} onPress={() => setAdding(true)} disabled={offline} accessibilityState={{ disabled: offline }} style={[styles.addButton, offline && styles.disabled]} testID="team-add">
          <Text variant="title" color="white">
            +
          </Text>
        </Pressable>
      </View>
      <QueryView query={members} isEmpty={(p) => p.items.length === 0} empty={<EmptyState icon="users" title={t('team.empty')} />}>
        {() => (
          <>
            <View style={styles.counts} testID="team-counts">
              {roles.map((r) => (
                <View key={r} style={styles.count} accessible accessibilityLabel={t(`team.count.${r}`, { count: counts[r] })}>
                  <Text variant="title" color="primaryDark">
                    {counts[r]}
                  </Text>
                  <Text variant="caption" color="muted">
                    {t(`team.countLabel.${r}`)}
                  </Text>
                </View>
              ))}
            </View>
            <View style={styles.list} testID="team-list">
              {items.map((m) => (
                <MemberRow key={m.userId} member={m} all={items} org={org} onOpen={() => setSelected(m.userId)} />
              ))}
            </View>
          </>
        )}
      </QueryView>
      <AddMemberSheet visible={addOpen} org={org} onClose={closeAdd} />
      <MemberSheet member={open} all={items} org={org} onClose={() => setSelected(null)} />
    </Screen>
  );
}

/** Applies a change after the self and last-admin checks; tells the admin when it is refused. */
function useMemberChange(all: readonly Member[]) {
  const myId = useSessionStore((s) => s.user?.id ?? null);
  const update = useUpdateMember();
  const remove = useRemoveMember();
  const toast = useToast();
  const offline = useIsOffline();
  const refuse = (m: Member, change: MemberChange): boolean => {
    if (offline) {
      toast.show(t('team.offline'), 'warning');
      return true;
    }
    const problem = memberChangeProblem(m, change, all, myId);
    if (problem) toast.show(t(problem === 'self' ? 'team.notSelf' : 'errors.lastAdmin'), 'warning');
    return !!problem;
  };
  return {
    myId,
    pending: update.isPending || remove.isPending,
    setActive: (m: Member, active: boolean) => {
      if (refuse(m, { active })) return;
      update.mutate(
        { userId: m.userId, patch: { active } },
        {
          onSuccess: () => toast.show(t(active ? 'team.accessOn' : 'team.accessOff', { name: m.name }), 'success'),
          onError: (e) => toast.show(friendlyMessage(e), 'warning'),
        },
      );
    },
    setRole: (m: Member, role: Role) => {
      if (role === m.role || refuse(m, { role })) return;
      update.mutate({ userId: m.userId, patch: { role } }, { onSuccess: () => toast.show(t('team.roleSaved', { name: m.name, role: t(ROLE_LABEL[role]) }), 'success'), onError: (e) => toast.show(friendlyMessage(e), 'warning') });
    },
    setSite: (m: Member, siteId: string | null) => {
      if (siteId === m.siteId) return;
      if (offline) return void toast.show(t('team.offline'), 'warning');
      update.mutate({ userId: m.userId, patch: { siteId } }, { onError: (e) => toast.show(friendlyMessage(e), 'warning') });
    },
    /** True when the removal may go ahead (the caller shows the confirmation first). */
    canRemove: (m: Member) => !refuse(m, { remove: true }),
    remove: (m: Member, orgName: string, done: () => void) =>
      remove.mutate(m.userId, {
        onSuccess: () => {
          toast.show(t('team.removed', { name: m.name, org: orgName }), 'success');
          done();
        },
        onError: (e) => toast.show(friendlyMessage(e), 'warning'),
      }),
  };
}

function MemberRow({ member: m, all, org, onOpen }: { member: Member; all: readonly Member[]; org: MyOrganization; onOpen: () => void }) {
  const change = useMemberChange(all);
  return (
    <Card padded={false} testID={`member-${m.username}`}>
      <View style={styles.row}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('team.manage', { name: m.name })} onPress={onOpen} style={({ pressed }) => [styles.rowMain, pressed && styles.pressed]} testID={`member-open-${m.username}`}>
          <Avatar name={m.name} size={48} />
          <View style={styles.flex}>
            <Text variant="bodyStrong" color={m.active ? 'ink' : 'muted'}>
              {m.name}
            </Text>
            <Text variant="caption" color="muted">
              {`@${m.username}`}
            </Text>
            <View style={styles.tags}>
              <RoleTag role={m.role} />
              <Text variant="micro" color="muted">
                {m.active ? siteLabel(org, m.siteId) : t('team.accessOffShort')}
              </Text>
            </View>
          </View>
        </Pressable>
        <View style={styles.switch}>
          <Toggle value={m.active} label={t('team.accessFor', { name: m.name })} onValueChange={(v) => change.setActive(m, v)} disabled={change.pending || m.userId === change.myId} />
        </View>
      </View>
    </Card>
  );
}

const ROLE_TAG: Record<Role, { bg: string; fg: 'primaryDark' | 'success' | 'ink' }> = {
  admin: { bg: colors.purpleSoft, fg: 'ink' },
  staff: { bg: colors.primarySoft, fg: 'primaryDark' },
  guard: { bg: colors.successSoft, fg: 'success' },
};

function RoleTag({ role }: { role: Role }) {
  return (
    <View style={[styles.tag, { backgroundColor: ROLE_TAG[role].bg }]}>
      <Text variant="micro" color={ROLE_TAG[role].fg}>
        {t(ROLE_LABEL[role])}
      </Text>
    </View>
  );
}

/** Role chips and site chips, shared by the add sheet and the member sheet. */
function RoleAndSite({ org, role, siteId, onRole, onSite, blurb }: { org: MyOrganization; role: Role; siteId: string | null; onRole: (r: Role) => void; onSite: (s: string | null) => void; blurb?: boolean }) {
  return (
    <>
      <Text variant="label">{t('team.roleIn', { org: org.name })}</Text>
      <View style={styles.chips}>
        {roles.map((r) => (
          <View key={r} style={styles.flex}>
            <Chip label={t(ROLE_LABEL[r])} selected={role === r} onPress={() => onRole(r)} />
          </View>
        ))}
      </View>
      {blurb ? (
        <Text variant="caption" color="muted" testID="team-blurb">
          {t(ROLE_BLURB[role])}
        </Text>
      ) : null}
      <Text variant="label">{t('team.worksAt')}</Text>
      <View style={styles.wrap}>
        <Chip label={t('team.allSites')} selected={siteId === null} onPress={() => onSite(null)} />
        {org.sites.map((s) => (
          <Chip key={s.id} label={s.name} selected={siteId === s.id} onPress={() => onSite(s.id)} />
        ))}
      </View>
    </>
  );
}

/** Waits until typing pauses before looking a username up. */
function useDebounced<T>(value: T, ms = 400): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setV(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return v;
}

/** Canvas ADD MEMBER SHEET: find a VisitorPro account by username, pick the role and the site, add. */
function AddMemberSheet({ visible, org, onClose }: { visible: boolean; org: MyOrganization; onClose: () => void }) {
  const [text, setText] = useState('');
  const [role, setRole] = useState<Role>('staff');
  const [siteId, setSiteId] = useState<string | null>(org.sites[0]?.id ?? null);
  const [error, setError] = useState<string | null>(null);
  const username = normalizeUsername(useDebounced(text));
  const lookup = useMemberLookup(isUsername(username) ? username : null);
  const add = useAddMember();
  const toast = useToast();
  const offline = useIsOffline();
  const found = lookup.status === 'found' && !lookup.member ? lookup : null;

  const close = () => {
    setText('');
    setRole('staff');
    setSiteId(org.sites[0]?.id ?? null);
    setError(null);
    onClose();
  };
  const submit = () => {
    if (!found) return;
    setError(null);
    add.mutate(
      { username: found.username, role, siteId },
      {
        onSuccess: (m) => {
          toast.show(t('team.added', { name: m.name, org: org.name }), 'success');
          close();
        },
        onError: (e) => setError(friendlyMessage(e)),
      },
    );
  };

  return (
    <Sheet visible={visible} onClose={close} title={t('team.addTitle')}>
      <View style={styles.sheet} testID="team-add-sheet">
        <Text variant="bodySmall" color="muted">
          {t('team.addBody', { org: org.name })}
        </Text>
        <Input label={t('team.username')} icon="user" placeholder={t('team.usernamePlaceholder')} value={text} onChangeText={setText} autoCapitalize="none" autoCorrect={false} testID="team-username" />
        {lookup.status === 'idle' ? (
          <Text variant="caption" color="muted">
            {t('team.addHint')}
          </Text>
        ) : null}
        {lookup.status === 'searching' ? (
          <Text variant="caption" color="muted">
            {t('team.searching')}
          </Text>
        ) : null}
        {lookup.status === 'none' ? (
          <Text variant="caption" color="danger" accessibilityRole="alert" testID="team-lookup-none">
            {t('team.noUser')}
          </Text>
        ) : null}
        {lookup.status === 'error' ? (
          <Text variant="caption" color="danger" accessibilityRole="alert">
            {friendlyMessage(lookup.error)}
          </Text>
        ) : null}
        {lookup.status === 'found' && lookup.member ? (
          <Text variant="caption" color="warning" testID="team-lookup-member">
            {t('team.alreadyMember', { org: org.name })}
          </Text>
        ) : null}
        {found ? (
          <Card tone="success" testID="team-lookup-found">
            <View style={styles.rowMain}>
              <Avatar name={found.name} size={44} />
              <View style={styles.flex}>
                <Text variant="bodyStrong">{found.name}</Text>
                <Text variant="caption" color="muted">
                  {t('team.foundUser', { username: found.username })}
                </Text>
              </View>
            </View>
          </Card>
        ) : null}
        {found ? <RoleAndSite org={org} role={role} siteId={siteId} onRole={setRole} onSite={setSiteId} blurb /> : null}
        {offline ? (
          <Text variant="caption" color="danger">
            {t('team.offline')}
          </Text>
        ) : null}
        {error ? (
          <Text variant="caption" color="danger" accessibilityRole="alert" testID="team-add-error">
            {error}
          </Text>
        ) : null}
        <View style={styles.buttons}>
          <View style={styles.flex}>
            <Button label={t('common.cancel')} variant="line" onPress={close} />
          </View>
          <View style={styles.flex}>
            <Button label={t('team.addSubmit')} onPress={submit} disabled={!found || offline} loading={add.isPending} testID="team-add-submit" />
          </View>
        </View>
      </View>
    </Sheet>
  );
}

/** Canvas MEMBER SHEET: role, site, access, and remove (with a confirmation). */
function MemberSheet({ member, all, org, onClose }: { member: Member | null; all: readonly Member[]; org: MyOrganization; onClose: () => void }) {
  const change = useMemberChange(all);
  const [confirming, setConfirming] = useState(false);
  const close = () => {
    setConfirming(false);
    onClose();
  };
  const self = !!member && member.userId === change.myId;
  return (
    <Sheet visible={!!member} onClose={close}>
      {member ? (
        <View style={styles.sheet} testID={`member-sheet-${member.username}`}>
          <View style={styles.rowMain}>
            <Avatar name={member.name} size={52} />
            <View style={styles.flex}>
              <Text variant="sheetTitle">{member.name}</Text>
              <Text variant="caption" color="muted">
                {`@${member.username} · ${org.name}`}
              </Text>
            </View>
            <IconButton icon="close" label={t('common.close')} onPress={close} />
          </View>
          {self ? (
            <Text variant="caption" color="muted" testID="member-self-note">
              {t('team.selfNote')}
            </Text>
          ) : null}
          <RoleAndSite org={org} role={member.role} siteId={member.siteId} onRole={(r) => change.setRole(member, r)} onSite={(s) => change.setSite(member, s)} />
          <Toggle value={member.active} label={t('team.accessTo', { org: org.name })} description={t('team.accessSub')} onValueChange={(v) => change.setActive(member, v)} disabled={change.pending || self} />
          {confirming ? (
            <Card tone="danger" testID="member-remove-confirm">
              <Text variant="bodyStrong">{t('team.removeConfirmTitle', { name: member.name })}</Text>
              <Text variant="caption" color="inkSoft">
                {t('team.removeConfirmBody', { org: org.name })}
              </Text>
              <View style={[styles.buttons, styles.top]}>
                <View style={styles.flex}>
                  <Button label={t('common.cancel')} variant="line" onPress={() => setConfirming(false)} />
                </View>
                <View style={styles.flex}>
                  <Button label={t('team.removeConfirm')} variant="danger" loading={change.pending} onPress={() => change.remove(member, org.name, close)} testID="member-remove-yes" />
                </View>
              </View>
            </Card>
          ) : (
            <Button label={t('team.remove')} variant="line" icon="logout" disabled={self} onPress={() => change.canRemove(member) && setConfirming(true)} testID="member-remove" />
          )}
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: { marginTop: spacing.md },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  addButton: { width: 52, height: 52, borderRadius: radius.iconButton + 2, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.5 },
  counts: { flexDirection: 'row', gap: spacing.sm },
  count: { flex: 1, alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.cardLarge, paddingVertical: spacing.md },
  list: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', paddingRight: spacing.lg },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  pressed: { opacity: 0.85 },
  switch: { justifyContent: 'center' },
  tags: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: 2 },
  tag: { borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  sheet: { gap: spacing.md },
  chips: { flexDirection: 'row', gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  buttons: { flexDirection: 'row', gap: spacing.sm },
});
