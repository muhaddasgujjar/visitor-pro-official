import type { Action } from '@/lib/permissions';

import type { TranslationKey } from '~/i18n';

export type NavIcon = 'grid' | 'people' | 'calendar' | 'truck' | 'shield' | 'team' | 'chart' | 'log' | 'book' | 'gear' | 'screen';

/** The sidebar. Each entry names the permission it needs (null: every console role). */
export type NavItem = { href: string; label: TranslationKey; icon: NavIcon; needs: Action | null };

export const NAV: readonly NavItem[] = [
  { href: '/', label: 'nav.overview', icon: 'grid', needs: null },
  { href: '/visitors', label: 'nav.visitors', icon: 'people', needs: null },
  { href: '/pre-registrations', label: 'nav.preRegistrations', icon: 'calendar', needs: 'visitor.register' },
  { href: '/equipment', label: 'nav.equipment', icon: 'truck', needs: null },
  { href: '/watchlist', label: 'nav.watchlist', icon: 'shield', needs: 'watchlist.edit' },
  { href: '/team', label: 'nav.team', icon: 'team', needs: 'members.manage' },
  { href: '/reports', label: 'nav.reports', icon: 'chart', needs: 'reports.view' },
  { href: '/audit', label: 'nav.audit', icon: 'log', needs: 'audit.read' },
  { href: '/front-desk', label: 'nav.frontDesk', icon: 'screen', needs: 'visit.checkInOut' },
  { href: '/playbook', label: 'nav.playbook', icon: 'book', needs: 'org.manage' },
  { href: '/settings', label: 'nav.settings', icon: 'gear', needs: 'org.manage' },
];
