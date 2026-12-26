'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

import { friendlyMessage } from '@/api/errors';
import { can, type Action } from '@/lib/permissions';

import { AlertList, useAlerts, useMarkAllRead } from '~/features/alerts/alerts';
import { t } from '~/i18n';
import { canUseConsole } from '~/lib/access';
import { longDate } from '~/lib/format';
import { googleClientId } from '~/lib/google';
import { NAV, NAV_GROUPS } from '~/lib/nav';
import { hoverRail, pinRail, useRail } from '~/lib/rail';
import { searchVisitors } from '~/lib/visitor-search';

import { GoogleButton } from './google-button';
import { Logo } from './logo';
import { NavGlyph } from './nav-glyph';
import { OfflineBanner } from './offline-banner';
import { useRole, useSession, useSessionApi } from './providers';
import { Avatar, buttonClass, cx } from './ui';

const useActiveOrg = () => useSession((s) => s.orgs.find((o) => o.id === s.orgId));

/** The organization in view; a list to pick from for people with more than one. */
function OrgSwitcher({ className }: { className?: string }) {
  const session = useSessionApi();
  const orgs = useSession((s) => s.orgs);
  const active = useActiveOrg();
  const choices = orgs.filter((o) => canUseConsole(o.role) || o.id === active?.id);
  const look = cx('min-h-touch truncate rounded-control bg-row px-4 text-sm font-bold text-ink', className);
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

const MENU_ROW = 'flex min-h-touch w-full items-center gap-3 rounded-control px-3 text-left text-sm font-semibold text-ink-soft transition hover:bg-row hover:text-ink';

/** Who is signed in; on wide windows a menu with Google and signing out. */
function Account() {
  const session = useSessionApi();
  const user = useSession((s) => s.user);
  const role = useRole();
  const { open, toggle, root, button } = useMenu();
  const [error, setError] = useState<string | null>(null);
  return (
    <div ref={root} className="relative">
      <button ref={button} type="button" aria-expanded={open} aria-controls="account-menu" onClick={toggle} className={'flex min-h-12 items-center gap-2.5 rounded-full border border-border bg-surface p-1 text-left transition hover:border-primary/40 xl:pr-3.5'}>
        <span className="sr-only">{t('header.account')}</span>
        <Avatar name={user?.name ?? '?'} size={38} />
        <span className="hidden min-w-0 max-w-36 text-sm leading-tight xl:block">
          <span className="block truncate font-bold">{user?.name}</span>
          <span className="block text-xs font-semibold text-muted">{role ? t(`role.${role}`) : null}</span>
        </span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="hidden text-muted xl:block">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div id="account-menu" className="absolute right-0 z-40 mt-2 w-72 animate-rise rounded-panel bg-surface p-2.5 shadow-[0_30px_60px_-24px_rgb(15_27_61/.45)] ring-1 ring-border">
          <div className="mb-1.5 rounded-control bg-row p-3.5 text-sm">
            <p className="truncate font-bold">{user?.name}</p>
            <p className="truncate text-xs font-semibold text-muted">{user?.email ?? user?.username}</p>
          </div>
          {googleClientId() && <GoogleButton intent="connect" label={t('google.connect')} className={MENU_ROW} onError={(e) => setError(friendlyMessage(e))} />}
          {error && (
            <p role="alert" className="px-3 py-1 text-xs font-semibold text-danger">
              {error}
            </p>
          )}
          <button type="button" onClick={() => void session.signOut()} className={cx(MENU_ROW, 'sm:hidden')}>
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

const ENTRY = 'flex items-center gap-3 rounded-control px-3 text-sm font-semibold transition';
const entryTone = (on: boolean) => (on ? 'bg-primary text-white shadow-primary' : 'text-ink-soft hover:bg-row hover:text-ink');

/**
 * Every page, down the left of wide windows: icons until the mouse or the keyboard reaches the bar, then
 * their names too. The button at the foot keeps it open. While it is only visiting it lies over the page,
 * so nothing moves under the mouse.
 */
function Sidebar() {
  const entries = useEntries();
  const { pinned, over } = useRail();
  const open = pinned || over;
  const name = cx('whitespace-nowrap transition-opacity duration-200', open ? 'opacity-100' : 'opacity-0');
  return (
    <aside
      onPointerEnter={(e) => e.pointerType === 'mouse' && hoverRail(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && hoverRail(false)}
      // Only the keyboard opens it by focus: a clicked link keeps the focus after the mouse has gone.
      onFocus={(e) => e.target.matches(':focus-visible') && hoverRail(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && hoverRail(false)}
      data-open={open}
      className={cx(
        'rail-edge fixed inset-y-0 left-0 z-30 hidden flex-col bg-rail text-white transition-[width,box-shadow] duration-300 ease-out lg:flex [&_:focus-visible]:outline-white',
        open ? 'w-[248px]' : 'w-[84px]',
        over && !pinned && 'shadow-[24px_0_60px_-20px_rgb(15_27_61/.45)]',
      )}
    >
      <Link href="/" aria-label={t('app.name')} className="flex h-[84px] flex-none items-center gap-3 overflow-hidden pl-[22px]">
        <Logo size={40} onBlue />
        <span className={cx('text-xl font-bold tracking-tight', name)}>{t('app.name')}</span>
      </Link>
      <nav aria-label={t('nav.label')} className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto py-4 [scrollbar-width:none]">
        {NAV_GROUPS.map((group) => {
          const items = entries.filter((n) => n.group === group);
          if (items.length === 0) return null;
          return (
            <ul key={group} aria-label={t(`nav.group.${group}`)} className="flex flex-col pl-4 not-first:mt-2.5 not-first:pt-2.5 not-first:[background:linear-gradient(rgb(255_255_255/.3),rgb(255_255_255/.3))_22px_0/calc(100%-44px)_1px_no-repeat]">
              {items.map((n) => (
                <li key={n.href}>
                  <Link href={n.href} aria-current={n.on ? 'page' : undefined} className={cx('flex h-11 items-center gap-4 rounded-l-full pl-4 text-[15px] font-semibold outline-offset-[-3px]', n.on ? 'rail-tab font-bold [&:focus-visible]:outline-primary!' : 'transition-colors hover:bg-white/15')}>
                    <span className="flex-none">
                      <NavGlyph icon={n.icon} size={20} />
                    </span>
                    <span className={name}>{t(n.label)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          );
        })}
      </nav>
      <div className="flex-none px-4 py-4">
        <button type="button" aria-pressed={pinned} onClick={() => pinRail(!pinned)} className="flex h-11 w-full items-center gap-4 overflow-hidden rounded-full pl-4 text-[15px] font-semibold outline-offset-[-3px] transition-colors hover:bg-white/15">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="flex-none">
            <rect x="3" y="4" width="18" height="16" rx="3" />
            <path d={pinned ? 'M9 4v16M16 9.5 13.5 12l2.5 2.5' : 'M9 4v16M13.5 9.5 16 12l-2.5 2.5'} />
          </svg>
          <span className={name}>{t('nav.keepOpen')}</span>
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
    <div ref={root} className="lg:hidden">
      <button ref={button} type="button" aria-expanded={open} aria-controls="console-menu" onClick={toggle} className={buttonClass('primary', 'min-h-12 rounded-full px-4 text-sm')}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
          <path d={open ? 'M6 6l12 12M18 6 6 18' : 'M4 7h16M4 12h16M4 17h16'} />
        </svg>
        {t('nav.menu')}
      </button>
      {open && (
        <div id="console-menu" className="absolute inset-x-4 top-[calc(100%+4px)] z-40 max-h-[calc(100dvh-100px)] animate-rise overflow-y-auto rounded-panel bg-surface p-4 shadow-[0_30px_60px_-24px_rgb(15_27_61/.45)] ring-1 ring-border sm:left-auto sm:w-[420px]">
          <div className="mb-3 flex sm:hidden">
            <OrgSwitcher className="w-full" />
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
                        <Link href={n.href} aria-current={n.on ? 'page' : undefined} className={cx(ENTRY, 'min-h-12', entryTone(n.on))}>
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

/** Finds a visitor from any page: Enter goes to Visitors with the words filled in. */
function Search() {
  const router = useRouter();
  return (
    <form
      role="search"
      className="relative hidden max-w-[440px] min-w-0 flex-1 md:block"
      onSubmit={(e) => {
        e.preventDefault();
        const input = e.currentTarget.elements.namedItem('find') as HTMLInputElement;
        searchVisitors(input.value.trim());
        input.value = '';
        router.push('/visitors');
      }}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted">
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.8-3.8" />
      </svg>
      <input type="search" name="find" aria-label={t('header.find')} placeholder={t('header.find')} maxLength={100} autoComplete="off" className="control min-h-12 w-full rounded-full! pr-4 pl-11 text-[15px]" />
    </form>
  );
}

function Bell() {
  const { open, toggle, root, button } = useMenu();
  const alerts = useAlerts();
  const readAll = useMarkAllRead();
  const unread = (alerts.data?.items ?? []).filter((a) => !a.readAt).length;
  return (
    <div ref={root} className="relative max-sm:static">
      <button ref={button} type="button" aria-expanded={open} aria-controls="alerts-menu" onClick={toggle} className="relative flex h-12 w-12 items-center justify-center rounded-full border border-border bg-surface text-ink transition hover:border-primary/40 hover:text-primary">
        <span className="sr-only">{unread > 0 ? t('alerts.openUnread', { n: unread }) : t('alerts.title')}</span>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M6 10a6 6 0 1 1 12 0c0 5 2 6 2 7H4c0-1 2-2 2-7zM10 20.5h4" />
        </svg>
        {unread > 0 && (
          <span aria-hidden className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[11px] font-bold text-white ring-2 ring-bg">
            {unread}
          </span>
        )}
      </button>
      {open && (
        <div id="alerts-menu" className="absolute right-0 z-40 mt-2 max-h-[min(520px,calc(100dvh-110px))] w-[340px] animate-rise overflow-y-auto rounded-panel bg-surface p-4 shadow-[0_30px_60px_-24px_rgb(15_27_61/.45)] ring-1 ring-border max-sm:inset-x-4 max-sm:w-auto">
          <div className="mb-1 flex min-h-touch items-center justify-between gap-3">
            <h2 className="text-lg font-bold">{t('alerts.title')}</h2>
            {unread > 0 && (
              <button type="button" disabled={readAll.isPending} onClick={() => readAll.mutate()} className="min-h-touch text-[13px] font-bold text-primary hover:underline">
                {t('alerts.readAll')}
              </button>
            )}
          </div>
          {readAll.isError && <p role="alert" className="mb-2 text-xs font-semibold text-danger">{friendlyMessage(readAll.error)}</p>}
          <AlertList />
        </div>
      )}
    </div>
  );
}

/** One click from every page; on phones it is in the account menu. */
function SignOut() {
  const session = useSessionApi();
  return (
    <button type="button" title={t('header.signOut')} aria-label={t('header.signOut')} onClick={() => void session.signOut()} className="flex h-12 w-12 items-center justify-center rounded-full border border-border bg-surface text-ink transition hover:border-danger/40 hover:text-danger max-sm:hidden">
      <SignOutGlyph />
    </button>
  );
}

function TopBar() {
  return (
    <div className="sticky top-0 z-20 flex h-[84px] items-center gap-2 bg-bg/90 px-4 backdrop-blur-md sm:gap-3 lg:px-8">
      <Link href="/" aria-label={t('app.name')} className="flex min-h-touch flex-none items-center lg:hidden">
        <Logo size={40} />
      </Link>
      <Search />
      <div className="ml-auto hidden min-w-0 sm:block">
        <OrgSwitcher className="min-h-12 max-w-56 rounded-full! border border-border bg-surface!" />
      </div>
      <div className="flex flex-none items-center gap-2 max-sm:ml-auto sm:gap-3">
        <Bell />
        <SignOut />
        <Account />
        <CompactMenu />
      </div>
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
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-sm font-semibold text-muted">
          {longDate(new Date())}
          {site ? ` · ${site}` : ''}
        </p>
        <h1 className="mt-1 text-[26px] font-bold leading-tight tracking-[-0.03em] sm:text-[30px]">{greet && name ? greeting(name, new Date().getHours()) : title}</h1>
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
  const { pinned } = useRail();
  return (
    <div className="min-h-screen transition-[padding] duration-300 ease-out lg:pl-(--rail)" style={{ '--rail': pinned ? '248px' : '84px' } as CSSProperties}>
      <Sidebar />
      <OfflineBanner />
      <TopBar />
      <div className="mx-auto max-w-[1640px] px-4 pt-3 pb-10 lg:px-8">
        <Header title={title} greet={greet} quickActions={quickActions} />
        <main className="animate-rise pt-6">{needs ? <Allowed needs={needs}>{children}</Allowed> : children}</main>
      </div>
    </div>
  );
}
