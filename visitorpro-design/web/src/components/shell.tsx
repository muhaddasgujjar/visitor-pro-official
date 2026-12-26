'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import { can, type Action } from '@/lib/permissions';

import { t } from '~/i18n';
import { canUseConsole } from '~/lib/access';
import { longDate } from '~/lib/format';
import { NAV, NAV_GROUPS } from '~/lib/nav';

import { Logo } from './logo';
import { NavGlyph } from './nav-glyph';
import { OfflineBanner } from './offline-banner';
import { useRole, useSession, useSessionApi } from './providers';
import { Avatar, buttonClass, cx } from './ui';

const useActiveOrg = () => useSession((s) => s.orgs.find((o) => o.id === s.orgId));

/** The organization in view; a list to pick from for people with more than one. */
function OrgSwitcher() {
  const session = useSessionApi();
  const orgs = useSession((s) => s.orgs);
  const active = useActiveOrg();
  const choices = orgs.filter((o) => canUseConsole(o.role) || o.id === active?.id);
  if (choices.length < 2) {
    return <p className="truncate rounded-control border border-white/10 bg-white/5 px-3.5 py-3 text-sm font-bold">{active?.name}</p>;
  }
  return (
    <label className="relative block">
      <span className="sr-only">{t('header.organization')}</span>
      <select
        value={active?.id ?? ''}
        onChange={(e) => session.selectOrg(e.target.value)}
        className="min-h-touch w-full truncate rounded-control border border-white/10 bg-white/5 px-3.5 text-sm font-bold text-white transition hover:bg-white/10"
      >
        {choices.map((o) => (
          <option key={o.id} value={o.id} className="text-ink">
            {o.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function Account() {
  const session = useSessionApi();
  const user = useSession((s) => s.user);
  const role = useRole();
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-2.5">
      <Avatar name={user?.name ?? '?'} size={38} />
      <div className="min-w-0 flex-1 text-sm">
        <p className="truncate font-bold">{user?.name}</p>
        <p className="text-xs font-semibold text-white/65">{role ? t(`role.${role}`) : null}</p>
      </div>
      <button
        type="button"
        onClick={() => void session.signOut()}
        aria-label={t('header.signOut')}
        title={t('header.signOut')}
        className="flex h-11 w-11 flex-none items-center justify-center rounded-control text-white/70 transition hover:bg-white/10 hover:text-white"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 8l-4 4 4 4M6 12h9" />
        </svg>
      </button>
    </div>
  );
}

function Navigation() {
  const path = usePathname();
  const role = useRole();
  const items = NAV.filter((n) => role && (n.needs === null || can(role, n.needs)));
  return (
    <nav aria-label={t('nav.label')} className="flex flex-col gap-5">
      {NAV_GROUPS.map((group) => {
        const entries = items.filter((n) => n.group === group);
        if (entries.length === 0) return null;
        return (
          <div key={group}>
            <p id={`nav-${group}`} className="mb-1.5 px-3 text-xs font-semibold text-white/60">
              {t(`nav.group.${group}`)}
            </p>
            <ul aria-labelledby={`nav-${group}`} className="flex flex-col gap-0.5">
              {entries.map((n) => {
                const on = n.href === '/' ? path === '/' : path.startsWith(n.href);
                return (
                  <li key={n.href}>
                    <Link
                      href={n.href}
                      aria-current={on ? 'page' : undefined}
                      className={cx(
                        'flex min-h-touch items-center gap-3 rounded-control px-3 text-sm font-bold transition lg:min-h-10',
                        on ? 'bg-primary text-white shadow-primary' : 'text-white/75 hover:bg-white/8 hover:text-white',
                      )}
                    >
                      <NavGlyph icon={n.icon} />
                      {t(n.label)}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

/** A dark column on wide windows; on phones and tablets a bar on top whose menu opens on demand. */
function Sidebar() {
  const [open, setOpen] = useState(false);
  return (
    <aside className="navy-surface sticky top-0 z-30 flex max-h-screen flex-col px-4 py-3 lg:h-screen lg:w-[264px] lg:flex-none lg:py-5">
      <div className="flex items-center gap-3 px-1">
        <Logo />
        <div className="mr-auto leading-tight">
          <p className="text-[17px] font-extrabold tracking-tight">{t('app.name')}</p>
          <p className="text-xs font-semibold text-white/65">{t('app.console')}</p>
        </div>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="console-menu"
          onClick={() => setOpen(!open)}
          className="flex min-h-touch items-center gap-2 rounded-control border border-white/15 px-3.5 text-sm font-bold lg:hidden"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
            <path d={open ? 'M6 6l12 12M18 6 6 18' : 'M4 7h16M4 12h16M4 17h16'} />
          </svg>
          {t('nav.menu')}
        </button>
      </div>
      <div id="console-menu" className={cx('mt-5 min-h-0 flex-1 flex-col gap-5 lg:flex', open ? 'flex' : 'hidden')}>
        <OrgSwitcher />
        <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1 [scrollbar-color:rgb(255_255_255/.2)_transparent] [scrollbar-width:thin]">
          <Navigation />
        </div>
        <div className="hidden rounded-2xl border border-white/10 bg-white/5 p-4 lg:[@media(min-height:1000px)]:block">
          <p className="text-sm font-bold">{t('nav.appTitle')}</p>
          <p className="mt-1 text-xs leading-relaxed text-white/70">{t('nav.appBody')}</p>
        </div>
        <Account />
      </div>
    </aside>
  );
}

/** What reception does most, one click from the first pages. */
function QuickActions() {
  const role = useRole();
  if (!role) return null;
  return (
    <div className="flex w-full flex-wrap gap-2.5 sm:w-auto">
      {can(role, 'visitor.register') && (
        <>
          <Link href="/register" className={buttonClass('primary', 'max-sm:w-full')}>
            <NavGlyph icon="personAdd" size={18} />
            {t('header.walkIn')}
          </Link>
          <Link href="/pre-registrations" className={buttonClass('soft', 'max-sm:flex-1 max-sm:px-2 max-sm:text-sm')}>
            <NavGlyph icon="calendar" size={18} />
            {t('header.preRegister')}
          </Link>
        </>
      )}
      {can(role, 'visit.checkInOut') && (
        <Link href="/front-desk" className={buttonClass('soft', 'max-sm:flex-1 max-sm:px-2 max-sm:text-sm')}>
          <NavGlyph icon="screen" size={18} />
          {t('header.frontDesk')}
        </Link>
      )}
    </div>
  );
}

function Header({ title, quickActions }: { title: string; quickActions: boolean }) {
  const active = useActiveOrg();
  const site = active?.sites.find((s) => s.id === active.siteId)?.name ?? active?.sites[0]?.name;
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 px-5 pt-7 lg:px-9 lg:pt-8">
      <div>
        <p className="text-sm font-semibold text-muted">
          {longDate(new Date())}
          {site ? ` · ${site}` : ''}
        </p>
        <h1 className="mt-1 text-[32px] font-extrabold leading-tight tracking-[-0.035em]">{title}</h1>
      </div>
      {quickActions && <QuickActions />}
    </header>
  );
}

/** A page an organization role may not open (e.g. staff on Team after a switch): say so, call nothing. */
function NotAllowed() {
  return <p className="rounded-panel border border-border bg-surface p-10 text-center text-sm font-semibold text-muted shadow-panel">{t('shell.notAllowed')}</p>;
}

/** Renders children only for a role that may do `needs`; says so otherwise. */
export function Allowed({ needs, children }: { needs: Action; children: ReactNode }) {
  const role = useSession((s) => s.orgs.find((o) => o.id === s.orgId)?.role);
  return role && can(role, needs) ? children : <NotAllowed />;
}

/**
 * `needs`: the permission the page asks for, the same as its sidebar entry.
 * `quickActions`: buttons beside the title for walk-ins, pre-registering and the front desk.
 */
export function Shell({ title, needs, quickActions = false, children }: { title: string; needs?: Action; quickActions?: boolean; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <Sidebar />
      <div className="min-w-0 flex-1">
        <OfflineBanner />
        <Header title={title} quickActions={quickActions} />
        <main className="animate-rise px-5 pt-6 pb-10 lg:px-9">{needs ? <Allowed needs={needs}>{children}</Allowed> : children}</main>
      </div>
    </div>
  );
}
