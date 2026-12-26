'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { friendlyMessage } from '@/api/errors';
import { can, type Action } from '@/lib/permissions';

import { t } from '~/i18n';
import { canUseConsole } from '~/lib/access';
import { longDate } from '~/lib/format';
import { googleClientId } from '~/lib/google';
import { NAV, NAV_GROUPS } from '~/lib/nav';

import { GoogleButton } from './google-button';
import { Logo } from './logo';
import { NavGlyph } from './nav-glyph';
import { OfflineBanner } from './offline-banner';
import { useRole, useSession, useSessionApi } from './providers';
import { Avatar, buttonClass, cx } from './ui';

const useActiveOrg = () => useSession((s) => s.orgs.find((o) => o.id === s.orgId));

const PILL = 'rounded-full bg-surface p-1.5 shadow-panel';

/** The organization in view; a list to pick from for people with more than one. */
function OrgSwitcher({ className }: { className?: string }) {
  const session = useSessionApi();
  const orgs = useSession((s) => s.orgs);
  const active = useActiveOrg();
  const choices = orgs.filter((o) => canUseConsole(o.role) || o.id === active?.id);
  const look = cx('min-h-14 truncate rounded-full bg-surface px-5 text-sm font-bold text-ink shadow-panel', className);
  if (choices.length < 2) return <p className={cx(look, 'content-center')}>{active?.name}</p>;
  return (
    <label className="min-w-0 flex-1">
      <span className="sr-only">{t('header.organization')}</span>
      <select value={active?.id ?? ''} onChange={(e) => session.selectOrg(e.target.value)} className={look}>
        {choices.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
    </label>
  );
}

const SignOutGlyph = () => (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 8l-4 4 4 4M6 12h9" />
  </svg>
);

/** Closes on Escape (giving the focus back to its button), on a click elsewhere and on another page. */
function useMenu() {
  const [openOn, setOpenOn] = useState<string | null>(null);
  const path = usePathname();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const open = openOn === path;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpenOn(null);
      button.current?.focus();
    };
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpenOn(null);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);
  return { open, toggle: () => setOpenOn(open ? null : path), root, button };
}

const MENU_ROW = 'flex min-h-touch w-full items-center gap-3 rounded-[14px] px-3 text-left text-sm font-semibold text-ink-soft transition hover:bg-row hover:text-ink';

/** Who is signed in; on wide windows a menu with Google and signing out. */
function Account() {
  const session = useSessionApi();
  const user = useSession((s) => s.user);
  const role = useRole();
  const { open, toggle, root, button } = useMenu();
  const [error, setError] = useState<string | null>(null);
  return (
    <div ref={root} className="relative">
      <button ref={button} type="button" aria-expanded={open} aria-controls="account-menu" onClick={toggle} className={cx(PILL, 'flex min-h-14 items-center gap-2.5 text-left transition hover:shadow-raised sm:pr-4')}>
        <span className="sr-only">{t('header.account')}</span>
        <Avatar name={user?.name ?? '?'} size={42} />
        <span className="hidden min-w-0 max-w-36 text-sm leading-tight sm:block">
          <span className="block truncate font-bold">{user?.name}</span>
          <span className="block text-xs font-semibold text-muted">{role ? t(`role.${role}`) : null}</span>
        </span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="hidden text-muted sm:block">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div id="account-menu" className="absolute right-0 z-40 mt-2 w-72 animate-rise rounded-[24px] bg-surface p-2.5 shadow-[0_30px_60px_-24px_rgb(15_27_61/.45)] ring-1 ring-border">
          <div className="mb-1.5 rounded-[16px] bg-row p-3.5 text-sm">
            <p className="truncate font-bold">{user?.name}</p>
            <p className="truncate text-xs font-semibold text-muted">{user?.email ?? user?.username}</p>
          </div>
          {googleClientId() && <GoogleButton intent="connect" label={t('google.connect')} className={MENU_ROW} onError={(e) => setError(friendlyMessage(e))} />}
          {error && (
            <p role="alert" className="px-3 py-1 text-xs font-semibold text-danger">
              {error}
            </p>
          )}
          <button type="button" onClick={() => void session.signOut()} className={MENU_ROW}>
            <SignOutGlyph />
            {t('header.signOut')}
          </button>
        </div>
      )}
    </div>
  );
}

function useEntries() {
  const path = usePathname();
  const role = useRole();
  return NAV.filter((n) => role && (n.needs === null || can(role, n.needs))).map((n) => ({ ...n, on: n.href === '/' ? path === '/' : path.startsWith(n.href) }));
}

/** Reception's pages, along the top of wide windows. */
function TopNavigation() {
  return (
    <nav aria-label={t('nav.label')} className={cx(PILL, 'hidden xl:block')}>
      <ul className="flex">
        {useEntries()
          .filter((n) => n.group === 'reception')
          .map((n) => (
            <li key={n.href}>
              <Link
                href={n.href}
                aria-current={n.on ? 'page' : undefined}
                className={cx('flex min-h-touch items-center whitespace-nowrap rounded-full px-4 text-sm font-semibold transition 2xl:px-5 2xl:text-[15px]', n.on ? 'ink-pill' : 'text-ink-soft hover:bg-row hover:text-ink')}
              >
                {t(n.label)}
              </Link>
            </li>
          ))}
      </ul>
    </nav>
  );
}

const RAIL_ITEM = 'group relative flex h-11 w-11 items-center justify-center rounded-full transition';

/** The name of an icon, beside it, on hover and keyboard focus. */
const RailLabel = ({ children }: { children: ReactNode }) => (
  <span aria-hidden className="pointer-events-none absolute left-[calc(100%+14px)] z-40 whitespace-nowrap rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-white opacity-0 shadow-lg transition group-hover:opacity-100 group-focus-visible:opacity-100">
    {children}
  </span>
);

/** Insight and setup as icons down the left of wide windows; signing out at the foot. */
function Rail() {
  const session = useSessionApi();
  const entries = useEntries();
  return (
    <aside className="sticky top-[88px] hidden h-[calc(100vh-104px)] flex-none flex-col gap-3 xl:flex">
      <nav aria-label={t('nav.more')} className="flex flex-col gap-3">
        {NAV_GROUPS.filter((g) => g !== 'reception').map((group) => {
          const items = entries.filter((n) => n.group === group);
          if (items.length === 0) return null;
          return (
            <ul key={group} aria-label={t(`nav.group.${group}`)} className={cx(PILL, 'flex flex-col gap-1')}>
              {items.map((n) => (
                <li key={n.href}>
                  <Link href={n.href} aria-label={t(n.label)} aria-current={n.on ? 'page' : undefined} className={cx(RAIL_ITEM, n.on ? 'ink-pill' : 'text-ink-soft hover:bg-row hover:text-ink')}>
                    <NavGlyph icon={n.icon} />
                    <RailLabel>{t(n.label)}</RailLabel>
                  </Link>
                </li>
              ))}
            </ul>
          );
        })}
      </nav>
      <div className={cx(PILL, 'mt-auto')}>
        <button type="button" onClick={() => void session.signOut()} aria-label={t('header.signOut')} className={cx(RAIL_ITEM, 'text-ink-soft hover:bg-danger-soft hover:text-danger')}>
          <SignOutGlyph />
          <RailLabel>{t('header.signOut')}</RailLabel>
        </button>
      </div>
    </aside>
  );
}

/** Every page in one list, for phones, tablets and narrow windows. */
function CompactMenu() {
  const { open, toggle, root, button } = useMenu();
  const entries = useEntries();
  return (
    <div ref={root} className="xl:hidden">
      <button ref={button} type="button" aria-expanded={open} aria-controls="console-menu" onClick={toggle} className="ink-pill flex min-h-14 items-center gap-2 rounded-full px-5 text-sm font-bold">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
          <path d={open ? 'M6 6l12 12M18 6 6 18' : 'M4 7h16M4 12h16M4 17h16'} />
        </svg>
        {t('nav.menu')}
      </button>
      {open && (
        <div id="console-menu" className="absolute inset-x-4 top-[calc(100%+4px)] z-40 max-h-[calc(100dvh-100px)] animate-rise overflow-y-auto rounded-[26px] bg-surface p-4 shadow-[0_30px_60px_-24px_rgb(15_27_61/.45)] ring-1 ring-border sm:left-auto sm:w-[420px]">
          <div className="mb-3 flex sm:hidden">
            <OrgSwitcher className="w-full bg-row shadow-none" />
          </div>
          <nav aria-label={t('nav.label')} className="flex flex-col gap-4">
            {NAV_GROUPS.map((group) => {
              const items = entries.filter((n) => n.group === group);
              if (items.length === 0) return null;
              return (
                <div key={group}>
                  <p id={`menu-${group}`} className="mb-1 px-3 text-xs font-semibold text-muted">
                    {t(`nav.group.${group}`)}
                  </p>
                  <ul aria-labelledby={`menu-${group}`} className="grid grid-cols-1 gap-1 min-[400px]:grid-cols-2">
                    {items.map((n) => (
                      <li key={n.href}>
                        <Link href={n.href} aria-current={n.on ? 'page' : undefined} className={cx('flex min-h-12 items-center gap-2.5 rounded-[14px] px-3 text-sm font-semibold transition', n.on ? 'ink-pill' : 'text-ink-soft hover:bg-row hover:text-ink')}>
                          <NavGlyph icon={n.icon} />
                          {t(n.label)}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </nav>
        </div>
      )}
    </div>
  );
}

function TopBar() {
  return (
    <div className="sticky top-0 z-30 flex items-center gap-2 bg-bg/85 px-4 py-3 backdrop-blur-md lg:px-6">
      <Link href="/" aria-label={t('app.name')} className={cx(PILL, 'flex min-h-14 items-center gap-2.5 sm:pr-5 xl:max-2xl:pr-1.5')}>
        <Logo size={42} />
        <span className="hidden text-[17px] font-bold tracking-tight sm:block xl:max-2xl:hidden">{t('app.name')}</span>
      </Link>
      <div className="mx-auto">
        <TopNavigation />
      </div>
      <div className="hidden min-w-0 sm:block">
        <OrgSwitcher className="max-w-52" />
      </div>
      <Account />
      <CompactMenu />
    </div>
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

function greeting(name: string, hour: number): string {
  return t(hour < 12 ? 'overview.greeting.morning' : hour < 18 ? 'overview.greeting.afternoon' : 'overview.greeting.evening', { name });
}

function Header({ title, greet, quickActions }: { title: string; greet: boolean; quickActions: boolean }) {
  const name = useSession((s) => s.user?.name.trim().split(/\s+/)[0]);
  const active = useActiveOrg();
  const site = active?.sites.find((s) => s.id === active.siteId)?.name ?? active?.sites[0]?.name;
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 pt-4 lg:pt-6">
      <div>
        <p className="text-sm font-semibold text-muted">
          {longDate(new Date())}
          {site ? ` · ${site}` : ''}
        </p>
        <h1 className="mt-1 text-[32px] font-semibold leading-tight tracking-[-0.045em] sm:text-[40px]">{greet && name ? greeting(name, new Date().getHours()) : title}</h1>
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
 * `needs`: the permission the page asks for, the same as its menu entry.
 * `greet`: says hello by name instead of the title.
 * `quickActions`: buttons beside the title for walk-ins, pre-registering and the front desk.
 */
export function Shell({ title, needs, greet = false, quickActions = false, children }: { title: string; needs?: Action; greet?: boolean; quickActions?: boolean; children: ReactNode }) {
  return (
    <div className="mx-auto min-h-screen max-w-[1760px]">
      <OfflineBanner />
      <TopBar />
      <div className="flex gap-6 px-4 pb-10 lg:px-6">
        <Rail />
        <div className="min-w-0 flex-1">
          <Header title={title} greet={greet} quickActions={quickActions} />
          <main className="animate-rise pt-6">{needs ? <Allowed needs={needs}>{children}</Allowed> : children}</main>
        </div>
      </div>
    </div>
  );
}
