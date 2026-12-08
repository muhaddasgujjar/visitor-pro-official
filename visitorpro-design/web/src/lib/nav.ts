import type { Action } from '@/lib/permissions';

import type { TranslationKey } from '~/i18n';

/** The sidebar. Each entry names the permission it needs (null: every console role). */
export type NavItem = { href: string; label: TranslationKey; icon: 'grid'; needs: Action | null };

export const NAV: readonly NavItem[] = [{ href: '/', label: 'nav.overview', icon: 'grid', needs: null }];
