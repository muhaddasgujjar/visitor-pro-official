import type { Action } from '@/lib/permissions';

import type { TranslationKey } from '~/i18n';

export type NavIcon = 'grid' | 'people' | 'calendar';

/** The sidebar. Each entry names the permission it needs (null: every console role). */
export type NavItem = { href: string; label: TranslationKey; icon: NavIcon; needs: Action | null };

export const NAV: readonly NavItem[] = [
  { href: '/', label: 'nav.overview', icon: 'grid', needs: null },
  { href: '/visitors', label: 'nav.visitors', icon: 'people', needs: null },
  { href: '/pre-registrations', label: 'nav.preRegistrations', icon: 'calendar', needs: 'visitor.register' },
];
