'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

import { can, type Action } from '@/lib/permissions';

import { t } from '~/i18n';
import { canUseConsole } from '~/lib/access';
import { longDate } from '~/lib/format';
import { NAV, type NavIcon } from '~/lib/nav';

import { Logo } from './logo';
import { OfflineBanner } from './offline-banner';
import { useSession, useSessionApi } from './providers';
import { Avatar, cx } from './ui';

const ICON_PATHS: Record<NavIcon, ReactNode> = {
  grid: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="2" />
      <rect x="14" y="3" width="7" height="7" rx="2" />
      <rect x="3" y="14" width="7" height="7" rx="2" />
      <rect x="14" y="14" width="7" height="7" rx="2" />
    </>
  ),
  people: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" />
      <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.3c2.2.7 3.5 2.6 3.5 5.7" />
    </>
  ),
  truck: (
    <>
      <path d="M2 6h11v10H2zM13 10h4l3 3v3h-7" />
      <circle cx="6.5" cy="17.5" r="2" />
      <circle cx="16.5" cy="17.5" r="2" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3 4.5 6v5.5c0 4.6 3.1 8.2 7.5 9.5 4.4-1.3 7.5-4.9 7.5-9.5V6z" />
      <path d="M9.5 12.5 11.3 14l3.4-3.8" />
    </>
  ),
  team: (
    <>
      <circle cx="12" cy="7.5" r="3.5" />
      <path d="M5 20c0-3.9 3.1-6.5 7-6.5s7 2.6 7 6.5" />
    </>
  ),
  chart: (
    <>
      <path d="M4 20h16" />
      <path d="M7 16v-5M12 16V6M17 16v-8" />
    </>
  ),
  log: (
    <>
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M14 3v5h5M9 12h7M9 16h7" />
    </>
  ),
  screen: (
    <>
      <rect x="2" y="4" width="20" height="13" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </>
  ),
  book: (
    <>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" />
      <path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5M9 8h7M9 12h5" />
    </>
  ),
  gear: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
};

function NavGlyph({ icon }: { icon: NavIcon }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {ICON_PATHS[icon]}
    </svg>
  );
}

function Sidebar() {
  const path = usePathname();
  const role = useSession((s) => s.orgs.find((o) => o.id === s.orgId)?.role);
  const items = NAV.filter((n) => role && (n.needs === null || can(role, n.needs)));
  return (
    <aside className="flex w-full flex-col gap-1.5 border-b border-border bg-surface px-[18px] py-6 lg:sticky lg:top-0 lg:h-screen lg:w-[268px] lg:flex-none lg:border-r lg:border-b-0">
      <div className="mb-5 flex items-center gap-2.5 px-2">
        <Logo />
        <span className="text-lg font-extrabold">{t('app.name')}</span>
      </div>
      <nav aria-label={t('nav.label')} className="flex flex-col gap-1">
        {items.map((n) => {
          const on = n.href === '/' ? path === '/' : path.startsWith(n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              aria-current={on ? 'page' : undefined}
              className={cx(
                'flex h-[46px] items-center gap-3 rounded-[14px] px-3.5 text-sm font-bold transition',
                on ? 'bg-primary-soft text-primary-dark' : 'text-ink-soft hover:bg-surface-tint',
              )}
            >
              <NavGlyph icon={n.icon} />
              {t(n.label)}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto hidden rounded-[18px] bg-ink p-4 text-white lg:block">
        <p className="text-sm font-extrabold">{t('nav.appTitle')}</p>
        <p className="mt-1 text-xs leading-relaxed text-white/75">{t('nav.appBody')}</p>
      </div>
    </aside>
  );
}

function Header({ title }: { title: string }) {
  const session = useSessionApi();
  const user = useSession((s) => s.user);
  const orgs = useSession((s) => s.orgs);
  const orgId = useSession((s) => s.orgId);
  const active = orgs.find((o) => o.id === orgId);
  const site = active?.sites.find((s) => s.id === active.siteId)?.name ?? active?.sites[0]?.name;
  const consoleOrgs = orgs.filter((o) => canUseConsole(o.role) || o.id === orgId);
  return (
    <header className="flex flex-wrap items-center gap-4 px-6 pt-6 lg:px-8">
      <div className="mr-auto">
        <h1 className="text-[28px] font-extrabold leading-tight">{title}</h1>
        <p className="text-sm font-semibold text-muted">
          {longDate(new Date())}
          {site ? ` · ${site}` : ''}
        </p>
      </div>
      {consoleOrgs.length > 1 ? (
        <label className="flex items-center gap-2 text-sm font-bold text-ink-soft">
          <span className="sr-only">{t('header.organization')}</span>
          <select
            value={orgId ?? ''}
            onChange={(e) => session.selectOrg(e.target.value)}
            className="min-h-touch rounded-[14px] border border-border bg-surface px-3 font-bold text-ink"
          >
            {consoleOrgs.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <span className="text-sm font-bold text-ink-soft">{active?.name}</span>
      )}
      <div className="flex items-center gap-3">
        <Avatar name={user?.name ?? '?'} size={40} />
        <div className="hidden text-sm sm:block">
          <p className="font-bold">{user?.name}</p>
          <p className="text-xs font-semibold text-muted">{active ? t(`role.${active.role}`) : null}</p>
        </div>
        <button
          type="button"
          onClick={() => void session.signOut()}
          className="min-h-touch rounded-[14px] border border-border bg-surface px-4 text-sm font-bold text-ink hover:bg-surface-tint"
        >
          {t('header.signOut')}
        </button>
      </div>
    </header>
  );
}

/** A page an organization role may not open (e.g. staff on Team after a switch): say so, call nothing. */
function NotAllowed() {
  return <p className="rounded-[22px] border border-border bg-surface p-8 text-center text-sm font-semibold text-muted">{t('shell.notAllowed')}</p>;
}

/** Renders children only for a role that may do `needs`; says so otherwise. */
export function Allowed({ needs, children }: { needs: Action; children: ReactNode }) {
  const role = useSession((s) => s.orgs.find((o) => o.id === s.orgId)?.role);
  return role && can(role, needs) ? children : <NotAllowed />;
}

/** `needs`: the permission the page asks for, the same as its sidebar entry. */
export function Shell({ title, needs, children }: { title: string; needs?: Action; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <Sidebar />
      <div className="min-w-0 flex-1">
        <OfflineBanner />
        <Header title={title} />
        <main className="px-6 py-6 lg:px-8">{needs ? <Allowed needs={needs}>{children}</Allowed> : children}</main>
      </div>
    </div>
  );
}
