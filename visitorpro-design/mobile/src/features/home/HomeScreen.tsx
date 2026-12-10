import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { VisitSummary } from '@/api/schema';
import { Avatar, Card, EmptyState, Icon, IconButton, QueryView, Screen, Text, useToast, type IconName } from '@/components/ui';
import { avatarTints } from '@/components/ui/Avatar';
import { useUnreadCount } from '@/features/alerts/queries';
import { useEmergencyStatus } from '@/features/emergency/queries';
import { StartEmergencySheet } from '@/features/emergency/StartEmergencySheet';
import { ROLE_LAYOUT } from '@/features/navigation/tabs';
import { OrgChip, OrgSwitcherSheet } from '@/features/orgs/OrgSwitcherSheet';
import { useOrgPlaybook } from '@/features/playbooks/useOrgPlaybook';
import { VisitorRow } from '@/features/visitors/components';
import { formatMinutes } from '@/features/visitors/format';
import { useVisitSummary } from '@/features/visitors/queries';
import { t, type TranslationKey } from '@/i18n';
import { SyncBanner } from '@/offline/SyncBanner';
import { can, type Action, type Role } from '@/lib/permissions';
import { useActiveOrg, useRole, useSessionStore } from '@/store/session';
import { colors, radius, spacing } from '@/theme';

export function greetingKey(hour: number): TranslationKey {
  if (hour < 12) return 'home.greeting.morning';
  if (hour < 17) return 'home.greeting.afternoon';
  return 'home.greeting.evening';
}

/** A quick action shows only when the role's permission allows it (rule 5). `href` null: a later milestone. */
type QuickAction = { key: string; label: TranslationKey; icon: IconName; requires: Action; href: Href | null };
const QUICK_ACTIONS: Record<string, QuickAction> = {
  scan: { key: 'scan', label: 'home.action.scan', icon: 'scan', requires: 'visit.checkInOut', href: '/scan' },
  register: { key: 'register', label: 'home.action.register', icon: 'plus', requires: 'visitor.register', href: '/register' },
  prebook: { key: 'prebook', label: 'home.action.prebook', icon: 'clock', requires: 'visitor.register', href: '/prebook' },
  passes: { key: 'passes', label: 'home.action.passes', icon: 'ticket', requires: 'visitor.register', href: '/passes' },
  equipment: { key: 'equipment', label: 'home.action.equipment', icon: 'truck', requires: 'equipment.create', href: '/equipment/new' },
  verify: { key: 'verify', label: 'home.action.verify', icon: 'check', requires: 'equipment.verify', href: { pathname: '/equipment', params: { tab: 'out' } } },
  team: { key: 'team', label: 'home.action.team', icon: 'shield', requires: 'members.manage', href: '/team' },
};

/**
 * The canvas admin home "Manage" grid. Each tile needs its own permission (rule 5); the grid is for
 * roles that manage the organization's members.
 */
const MANAGE: QuickAction[] = [
  { key: 'team', label: 'home.manage.team', icon: 'shield', requires: 'members.manage', href: '/team' },
  { key: 'reports', label: 'home.manage.reports', icon: 'chart', requires: 'reports.view', href: '/reports' },
  { key: 'requests', label: 'home.manage.requests', icon: 'user', requires: 'request.decide', href: '/requests' },
  { key: 'watchlist', label: 'home.manage.watchlist', icon: 'eyeOff', requires: 'watchlist.edit', href: '/watchlist' },
  { key: 'audit', label: 'home.manage.audit', icon: 'list', requires: 'audit.read', href: '/audit' },
  { key: 'emergency', label: 'home.manage.emergency', icon: 'siren', requires: 'emergency.start', href: '/emergency' },
  { key: 'organization', label: 'home.manage.organization', icon: 'building', requires: 'org.manage', href: '/organization' },
  { key: 'settings', label: 'home.manage.settings', icon: 'key', requires: 'org.manage', href: '/settings' },
];

export function manageTilesFor(role: Role): QuickAction[] {
  return can(role, 'members.manage') ? MANAGE.filter((a) => can(role, a.requires)) : [];
}

/**
 * Tile order per work layout (the same desk and gate layouts as the tab bar). Desk: the canvas staff
 * home (Scan in, Register, Pre-book, Passes). Gate: scanning, walk-ins and the equipment checks.
 */
const ACTION_ORDER: Record<'desk' | 'gate', string[]> = {
  desk: ['scan', 'register', 'prebook', 'passes', 'equipment', 'verify', 'team'],
  gate: ['scan', 'register', 'equipment', 'verify', 'prebook', 'passes'],
};

/** Four tiles at most: the first ones in the layout's order that the role's permissions allow. */
export function quickActionsFor(role: Role): QuickAction[] {
  return ACTION_ORDER[ROLE_LAYOUT[role]]
    .map((k) => QUICK_ACTIONS[k]!)
    .filter((a) => can(role, a.requires))
    .slice(0, 4);
}

/** Home for every role: live card, quick actions, tools card, requests, recent visitors and (admin) the overview. */
export function HomeScreen() {
  const user = useSessionStore((s) => s.user);
  const org = useActiveOrg();
  const role = useRole();
  const toast = useToast();
  const [switcher, setSwitcher] = useState(false);
  const [starting, setStarting] = useState(false);
  const emergency = useEmergencyStatus().data;
  const summary = useVisitSummary();
  const unread = useUnreadCount().data?.unread ?? 0;
  const playbook = useOrgPlaybook();

  if (!org || !user || !role) return null;
  const site = org.sites.find((s) => s.id === org.siteId)?.name ?? t('home.allGates');
  const later = (label: string) => toast.show(t('states.comingSoonToast', { name: label }), 'warning');

  return (
    <Screen tabBarInset testID="home-screen">
      <View style={styles.header}>
        <OrgChip onPress={() => setSwitcher(true)} />
        <View style={styles.headerRight}>
          <IconButton icon="bell" label={unread > 0 ? t('home.alertsUnread', { count: unread }) : t('home.alerts')} badge={unread > 0} onPress={() => router.push('/alerts')} />
          <Pressable accessibilityRole="button" accessibilityLabel={t('home.openProfile')} onPress={() => router.push('/profile')} hitSlop={4}>
            <Avatar name={user.name} size={44} color={user.avatarPreset !== null ? avatarTints[user.avatarPreset] : undefined} />
          </Pressable>
        </View>
      </View>
      <View>
        <Text variant="bodySmall" color="muted">
          {t(greetingKey(new Date().getHours()))}
        </Text>
        <Text variant="display" testID="home-name">
          {user.name}
        </Text>
      </View>

      <SyncBanner />
      <QueryView query={summary}>
        {(s) => (
          <>
            <LiveCard summary={s} site={site} />

            <View style={styles.actions} testID="home-actions">
              {quickActionsFor(role).map((a) => (
                <Pressable
                  key={a.key}
                  accessibilityRole="button"
                  accessibilityLabel={t(a.label)}
                  onPress={() => (a.href ? router.push(a.href) : later(t(a.label)))}
                  style={({ pressed }) => [styles.action, pressed && styles.pressed]}
                  testID={`home-action-${a.key}`}
                >
                  <View style={styles.actionIcon}>
                    <Icon name={a.icon} size={22} color="primaryDark" />
                  </View>
                  <Text variant="micro" align="center" numberOfLines={2}>
                    {t(a.label)}
                  </Text>
                </Pressable>
              ))}
            </View>

            {can(role, 'reports.view') ? <Overview summary={s} /> : null}
            <Manage role={role} />

            <Card tone="primary" testID="home-tools" onPress={() => router.push('/tools')}>
              <View style={styles.rowCenter}>
                <Avatar name={playbook.label} size={42} square color={playbook.color} />
                <View style={styles.flex}>
                  <Text variant="bodyStrong">{t('home.tools', { type: playbook.label })}</Text>
                  <Text variant="caption" color="muted">
                    {t('home.toolsSub', { count: playbook.scenarios.length })}
                  </Text>
                </View>
                <Icon name="chevronRight" color="muted" />
              </View>
            </Card>

            {can(role, 'request.decide') ? (
              <Card tone={s.pendingRequests > 0 ? 'warning' : 'default'} testID="home-requests" onPress={() => router.push('/requests')}>
                <View style={styles.rowCenter}>
                  <Icon name="mail" color={s.pendingRequests > 0 ? 'warning' : 'muted'} />
                  <View style={styles.flex}>
                    <Text variant="bodyStrong">{t('home.requests')}</Text>
                    <Text variant="caption" color="muted">
                      {s.pendingRequests > 0 ? t('home.requestsWaiting', { count: s.pendingRequests }) : t('home.requestsNone')}
                    </Text>
                  </View>
                  <Icon name="chevronRight" color="muted" />
                </View>
              </Card>
            ) : null}

            {s.overstay > 0 ? (
              <Card tone="warning" testID="home-overstay" onPress={() => router.push('/alerts')}>
                <View style={styles.rowCenter}>
                  <Icon name="clock" color="warning" />
                  <View style={styles.flex}>
                    <Text variant="bodyStrong">{t('home.overstayTitle', { count: s.overstay })}</Text>
                    <Text variant="caption" color="muted">
                      {t('home.overstayBody')}
                    </Text>
                  </View>
                  <Icon name="chevronRight" color="muted" />
                </View>
              </Card>
            ) : null}

            {can(role, 'emergency.start') && !emergency?.active ? (
              <Card tone="danger" testID="home-emergency" onPress={() => setStarting(true)} accessibilityLabel={t('emergency.start')}>
                <View style={styles.rowCenter}>
                  <Icon name="siren" color="danger" />
                  <View style={styles.flex}>
                    <Text variant="bodyStrong">{t('emergency.start')}</Text>
                    <Text variant="caption" color="muted">
                      {t('home.emergencySub')}
                    </Text>
                  </View>
                  <Icon name="chevronRight" color="muted" />
                </View>
              </Card>
            ) : null}

            <View style={styles.sectionHead}>
              <Text variant="headline">{t('home.recent')}</Text>
              <Pressable accessibilityRole="link" onPress={() => router.push('/visitors')} hitSlop={8}>
                <Text variant="label" color="primary">
                  {t('home.seeAll')}
                </Text>
              </Pressable>
            </View>
            {s.recent.length === 0 ? (
              <Card>
                <EmptyState icon="users" title={t('home.noVisitors')} body={t('home.noVisitorsBody')} />
              </Card>
            ) : (
              <View style={styles.list} testID="home-recent">
                {s.recent.map((v) => (
                  <VisitorRow key={v.id} visit={v} onPress={() => router.push({ pathname: '/visit/[id]', params: { id: v.id } })} />
                ))}
              </View>
            )}
          </>
        )}
      </QueryView>
      <OrgSwitcherSheet visible={switcher} onClose={() => setSwitcher(false)} />
      <StartEmergencySheet visible={starting} onClose={() => setStarting(false)} />
    </Screen>
  );
}

function LiveCard({ summary: s, site }: { summary: VisitSummary; site: string }) {
  const share = s.capacity ? Math.min(1, s.onSite / s.capacity) : 0;
  return (
    <View style={styles.live} testID="home-live">
      <View style={styles.rowCenter}>
        <View style={styles.dot} />
        <Text variant="label" color="white">
          {t('home.live', { site })}
        </Text>
      </View>
      <Text variant="display" color="white" style={styles.count} testID="home-on-site">
        {s.onSite}
      </Text>
      <Text variant="bodyStrong" color="white">
        {t('home.onSite')}
      </Text>
      <Text variant="caption" color="white" style={styles.sub} testID="home-live-sub">
        {t('home.expected', { count: s.expected })} · {t('home.left', { count: s.leftToday })}
        {s.overstay > 0 ? ` · ${t('home.overstay', { count: s.overstay })}` : ''}
      </Text>
      {s.capacity ? (
        <View style={styles.capacity} testID="home-capacity">
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${Math.round(share * 100)}%` }]} />
          </View>
          <Text variant="micro" color="white" style={styles.sub}>
            {t('home.capacity', { count: s.onSite, capacity: s.capacity })}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function Overview({ summary: s }: { summary: VisitSummary }) {
  const tiles: { key: string; label: TranslationKey; value: string; icon: IconName }[] = [
    { key: 'staff', label: 'home.stat.staffOnDuty', value: String(s.staffOnDuty), icon: 'shield' },
    { key: 'passes', label: 'home.stat.activePasses', value: String(s.activePasses), icon: 'ticket' },
    { key: 'alerts', label: 'home.stat.openAlerts', value: String(s.openAlerts), icon: 'bell' },
    { key: 'avg', label: 'home.stat.avgVisit', value: formatMinutes(s.avgVisitMinutes), icon: 'clock' },
  ];
  return (
    <View style={styles.gap} testID="home-overview">
      <Text variant="headline">{t('home.overview')}</Text>
      <View style={styles.tiles}>
        {tiles.map((x) => (
          <View key={x.key} style={styles.tile} testID={`home-stat-${x.key}`}>
            <Icon name={x.icon} size={18} color="muted" />
            <Text variant="title">{x.value}</Text>
            <Text variant="caption" color="muted">
              {t(x.label)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function Manage({ role }: { role: Role }) {
  const tiles = manageTilesFor(role);
  if (tiles.length === 0) return null;
  return (
    <View style={styles.gap} testID="home-manage">
      <Text variant="headline">{t('home.manage')}</Text>
      <View style={styles.manage}>
        {tiles.map((a) => (
          <Pressable
            key={a.key}
            accessibilityRole="button"
            accessibilityLabel={t(a.label)}
            onPress={() => a.href && router.push(a.href)}
            style={({ pressed }) => [styles.manageTile, pressed && styles.pressed]}
            testID={`home-manage-${a.key}`}
          >
            <View style={styles.actionIcon}>
              <Icon name={a.icon} size={20} color="primaryDark" />
            </View>
            <Text variant="micro" align="center" numberOfLines={2}>
              {t(a.label)}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  manage: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  manageTile: {
    flexBasis: '22%',
    flexGrow: 1,
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.cardLarge,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xxs,
    minHeight: 88,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  live: { backgroundColor: colors.primary, borderRadius: radius.cardLarge, padding: spacing.xl, gap: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.warningBright },
  count: { fontSize: 44, lineHeight: 50 },
  sub: { opacity: 0.85 },
  capacity: { gap: spacing.xs, marginTop: spacing.xs },
  track: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.white },
  actions: { flexDirection: 'row', gap: spacing.sm },
  action: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.cardLarge,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
    minHeight: 88,
  },
  actionIcon: { width: 44, height: 44, borderRadius: radius.iconButton, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.85 },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  gap: { gap: spacing.md },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { flexBasis: '48%', flexGrow: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.cardLarge, padding: spacing.lg, gap: 2 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  list: { gap: spacing.sm },
});
