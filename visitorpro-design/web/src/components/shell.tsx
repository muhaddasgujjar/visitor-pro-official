'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

import { can } from '@/lib/permissions';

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

export function Shell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <Sidebar />
      <div className="min-w-0 flex-1">
        <OfflineBanner />
        <Header title={title} />
        <main className="px-6 py-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
