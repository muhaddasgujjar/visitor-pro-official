import type { Action } from '@/lib/permissions';

import type { TranslationKey } from '~/i18n';

export type NavIcon = 'grid' | 'people' | 'calendar' | 'truck' | 'shield' | 'team' | 'chart' | 'log' | 'book' | 'gear' | 'screen' | 'personAdd';

/**
 * The menu's groups. Reception's daily pages are words along the top; the other two are the icon rail on
 * the left. Each entry names the permission it needs (null: every console role).
 */
export const NAV_GROUPS = ['reception', 'oversight', 'manage'] as const;
export type NavGroup = (typeof NAV_GROUPS)[number];

export type NavItem = { href: string; group: NavGroup; label: TranslationKey; icon: NavIcon; needs: Action | null };

export const NAV: readonly NavItem[] = [
  { href: '/', group: 'reception', label: 'nav.overview', icon: 'grid', needs: null },
  { href: '/visitors', group: 'reception', label: 'nav.visitors', icon: 'people', needs: null },
  { href: '/register', group: 'reception', label: 'nav.walkIn', icon: 'personAdd', needs: 'visitor.register' },
  { href: '/pre-registrations', group: 'reception', label: 'nav.preRegistrations', icon: 'calendar', needs: 'visitor.register' },
  { href: '/front-desk', group: 'reception', label: 'nav.frontDesk', icon: 'screen', needs: 'visit.checkInOut' },
  { href: '/equipment', group: 'reception', label: 'nav.equipment', icon: 'truck', needs: null },
  { href: '/watchlist', group: 'oversight', label: 'nav.watchlist', icon: 'shield', needs: 'watchlist.edit' },
  { href: '/reports', group: 'oversight', label: 'nav.reports', icon: 'chart', needs: 'reports.view' },
  { href: '/audit', group: 'oversight', label: 'nav.audit', icon: 'log', needs: 'audit.read' },
  { href: '/team', group: 'manage', label: 'nav.team', icon: 'team', needs: 'members.manage' },
  { href: '/playbook', group: 'manage', label: 'nav.playbook', icon: 'book', needs: 'org.manage' },
  { href: '/settings', group: 'manage', label: 'nav.settings', icon: 'gear', needs: 'org.manage' },
];
