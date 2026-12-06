import type { IconName } from '@/components/ui/Icon';
import type { TranslationKey } from '@/i18n';
import { can, roles, type Action, type Role } from '@/lib/permissions';

export type TabKey = 'home' | 'visitors' | 'passes' | 'alerts' | 'team' | 'reports' | 'profile';
export type TabItem = { key: TabKey; label: TranslationKey; icon: IconName };
export type CenterAction = { key: 'register' | 'scan'; label: TranslationKey; icon: IconName };
export type TabConfig = { left: [TabItem, TabItem]; center: CenterAction; right: TabItem[] };

/** Every tab, with the permission it needs. A tab whose action the role lacks never appears. */
const TABS: Record<TabKey, TabItem & { requires?: Action }> = {
  home: { key: 'home', label: 'tabs.home', icon: 'home' },
  visitors: { key: 'visitors', label: 'tabs.visitors', icon: 'users' },
  passes: { key: 'passes', label: 'tabs.passes', icon: 'ticket', requires: 'visitor.register' },
  alerts: { key: 'alerts', label: 'tabs.alerts', icon: 'bell' },
  team: { key: 'team', label: 'tabs.team', icon: 'shield', requires: 'members.manage' },
  reports: { key: 'reports', label: 'tabs.reports', icon: 'chart', requires: 'reports.view' },
  profile: { key: 'profile', label: 'tabs.profile', icon: 'user' },
};

const CENTER: Record<CenterAction['key'], CenterAction & { requires: Action }> = {
  register: { key: 'register', label: 'tabs.registerVisitor', icon: 'plus', requires: 'visitor.register' },
  scan: { key: 'scan', label: 'tabs.scanPass', icon: 'scan', requires: 'visit.checkInOut' },
};

/**
 * Two bar layouts from the design canvas. Desk roles manage visitors and the team; gate roles scan.
 * `right` lists tabs in order of preference: the first two the role is allowed to use are shown.
 */
type Layout = { left: [TabItem, TabItem]; center: CenterAction['key'][]; right: TabKey[] };
const LAYOUTS: Record<'desk' | 'gate', Layout> = {
  desk: { left: [TABS.home, TABS.visitors], center: ['register', 'scan'], right: ['team', 'reports', 'passes', 'alerts', 'profile'] },
  gate: {
    left: [
      { ...TABS.home, label: 'tabs.gate' },
      { ...TABS.visitors, label: 'tabs.onSite' },
    ],
    center: ['scan', 'register'],
    right: ['alerts', 'profile'],
  },
};

/** Which layout each role works in (the canvas: admin and staff at a desk, guards at the gate). */
export const ROLE_LAYOUT: Readonly<Record<Role, keyof typeof LAYOUTS>> = { admin: 'desk', staff: 'desk', guard: 'gate' };

function allowed(role: Role, item: { requires?: Action }): boolean {
  return !item.requires || can(role, item.requires);
}

export function buildTabs(role: Role): TabConfig {
  const layout = LAYOUTS[ROLE_LAYOUT[role]];
  const center = layout.center.map((k) => CENTER[k]).find((c) => allowed(role, c)) ?? CENTER.scan;
  const right = layout.right
    .map((k) => TABS[k])
    .filter((t) => allowed(role, t))
    .slice(0, 2)
    .map(({ requires: _r, ...t }) => t);
  const { requires: _c, ...centerAction } = center;
  return { left: layout.left, center: centerAction, right };
}

export const TABS_BY_ROLE: Readonly<Record<Role, TabConfig>> = Object.fromEntries(roles.map((r) => [r, buildTabs(r)])) as Record<Role, TabConfig>;

/** Tabs the role may open, including ones reached from the header (profile) rather than the bar. */
export function canOpenTab(role: Role, key: TabKey): boolean {
  return allowed(role, TABS[key]);
}

/** Label and icon of every tab, for screens that show the tab's name. */
export const TAB_META: Readonly<Record<TabKey, TabItem>> = TABS;
