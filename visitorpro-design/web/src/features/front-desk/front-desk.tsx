'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';

import { friendlyMessage, isApiError } from '@/api/errors';
import type { ScanResult, Visit } from '@/api/schema';

import { Logo } from '~/components/logo';
import { OfflineBanner } from '~/components/offline-banner';
import { useLiveConnected, usePollInterval, useSession, useSessionApi } from '~/components/providers';
import { Allowed } from '~/components/shell';
import { Avatar, Button, buttonClass, Card, cx, Empty, ErrorState, Loading, Switch, Tag } from '~/components/ui';
import { t } from '~/i18n';
import { longDate, time } from '~/lib/format';

import { byExpected, byOnSite, displayName, lookupProblem, matches, today } from './front-desk-rules';

const LIST_LIMIT = 100;
/** After two quiet minutes the desk clears what the last person typed. */
export const IDLE_MS = 120_000;
const PRIVACY_KEY = 'vp.frontDesk.hideSurnames';

const BIG_INPUT =
  'control min-h-14 w-full px-5 text-lg';

function useOrg() {
  return useSession((s) => s.orgId) ?? '';
}

/** The clock ticks every 15 seconds; it also moves the lists to a new day at midnight. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** Keeps a large display awake while the desk is open, where the browser allows it. */
function useWakeLock() {
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    let stopped = false;
    const ask = async () => {
      try {
        const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock;
        if (!wl || document.visibilityState !== 'visible') return;
        lock = await wl.request('screen');
        if (stopped) void lock.release();
      } catch {
        // Refused (battery saver, no permission): the screen may sleep; nothing else changes.
      }
    };
    void ask();
    const onVisible = () => void ask();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release().catch(() => undefined);
    };
  }, []);
}

function useHideSurnames(): [boolean, (v: boolean) => void] {
  const [hide, setHide] = useState(true);
  useEffect(() => {
    // Read after mount: the server render has no localStorage.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (localStorage.getItem(PRIVACY_KEY) === 'false') setHide(false);
  }, []);
  return [
    hide,
    (v) => {
      setHide(v);
      localStorage.setItem(PRIVACY_KEY, String(v));
    },
  ];
}

type Done = { tone: 'success' | 'danger'; text: string };

function useDeskActions(onDone: (d: Done) => void) {
  const { api } = useSessionApi();
  const org = useOrg();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ visit, action }: { visit: Visit; action: 'check_in' | 'check_out'; shown: string }) => {
      const opts = { idempotencyKey: crypto.randomUUID() };
      return action === 'check_in' ? api.visits.checkIn(visit.id, {}, opts) : api.visits.checkOut(visit.id, {}, opts);
    },
    onSuccess: (_v, { action, shown }) => onDone({ tone: 'success', text: t(action === 'check_in' ? 'desk.checkedIn' : 'desk.checkedOut', { name: shown }) }),
    onError: (e, { action, shown }) => {
      // Another device got there first: the desk shows the outcome, not an error.
      if (isApiError(e) && (e.code === 'already_checked_in' || e.code === 'already_checked_out')) {
        onDone({ tone: 'success', text: t(action === 'check_in' ? 'desk.alreadyIn' : 'desk.alreadyOut', { name: shown }) });
      } else onDone({ tone: 'danger', text: friendlyMessage(e) });
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: [org, 'visits'] });
      void qc.invalidateQueries({ queryKey: [org, 'summary'] });
    },
  });
}

type Actions = ReturnType<typeof useDeskActions>;

function VisitRow({ v, kind, hide, actions }: { v: Visit; kind: 'arriving' | 'onsite'; hide: boolean; actions: Actions }) {
  const shown = displayName(v.visitor.name, hide);
  const busy = actions.isPending && actions.variables?.visit.id === v.id;
  const action = kind === 'arriving' ? 'check_in' : 'check_out';
  const label = t(kind === 'arriving' ? 'desk.checkIn' : 'desk.checkOut');
  return (
    <li className="flex items-center gap-4 border-t border-surface-tint px-5 py-4 first:border-t-0">
      <Avatar name={v.visitor.name} size={48} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[17px] font-extrabold text-ink">{shown}</p>
        <p className="truncate text-sm font-semibold text-muted">
          {[v.visitor.company, v.hostName && t('desk.meeting', { host: v.hostName })].filter(Boolean).join(' · ')}
        </p>
      </div>
      <div className="hidden flex-none text-right sm:block">
        <p className="text-base font-extrabold tabular-nums text-ink">{time(kind === 'arriving' ? v.expectedAt : v.inAt)}</p>
        {v.status === 'overstay' ? <Tag tone="danger">{t('desk.overstay')}</Tag> : v.passNumber && <p className="text-xs font-bold text-muted">{v.passNumber}</p>}
      </div>
      <Button
        variant={kind === 'arriving' ? 'primary' : 'soft'}
        className="min-h-14! flex-none px-6 text-base"
        disabled={busy}
        aria-label={`${label}: ${shown}`}
        onClick={() => actions.mutate({ visit: v, action, shown })}
      >
        {busy ? t('desk.working') : label}
      </Button>
    </li>
  );
}

function Column({ title, kind, query, search, hide, actions, empty }: {
  title: string;
  kind: 'arriving' | 'onsite';
  query: { data?: Visit[]; isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown };
  search: string;
  hide: boolean;
  actions: Actions;
  empty: string;
}) {
  const all = query.data ?? [];
  const items = all.filter((v) => matches(v, search));
  const id = `desk-${kind}`;
  return (
    <Card className="flex min-h-0 flex-col overflow-hidden">
      <div className="flex items-baseline gap-3 border-b border-surface-tint px-5 py-4">
        <h2 id={id} className="text-xl font-extrabold">
          {title}
        </h2>
        {query.data && <span className="text-xl font-extrabold tabular-nums text-muted">{all.length}</span>}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {query.isPending ? (
          <Loading />
        ) : query.isError && !query.data ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : items.length === 0 ? (
          <Empty>{search.trim() ? t('desk.noMatch', { q: search.trim() }) : empty}</Empty>
        ) : (
          <ul aria-labelledby={id}>
            {items.map((v) => (
              <VisitRow key={v.id} v={v} kind={kind} hide={hide} actions={actions} />
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

function CodeLookup({ code, setCode, result, setResult, hide, actions }: {
  code: string;
  setCode: (s: string) => void;
  result: ScanResult | null;
  setResult: (r: ScanResult | null) => void;
  hide: boolean;
  actions: Actions;
}) {
  const { api } = useSessionApi();
  const siteId = useSession((s) => s.orgs.find((o) => o.id === s.orgId)?.siteId ?? null);
  const lookup = useMutation({ mutationFn: (c: string) => api.passes.lookupCode({ code: c, siteId }), onSuccess: setResult });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const c = code.trim();
    if (c) lookup.mutate(c);
  }

  const problem = result ? lookupProblem(result) : null;
  const v = result?.visit;
  return (
    <Card className="p-5">
      <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3">
        <label className="min-w-[220px] flex-1">
          <span className="mb-1.5 block text-sm font-bold text-ink-soft">{t('desk.code')}</span>
          <input
            value={code}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase());
              setResult(null);
              lookup.reset();
            }}
            placeholder={t('desk.codePlaceholder')}
            autoComplete="off"
            spellCheck={false}
            maxLength={24}
            className={cx(BIG_INPUT, 'font-mono tracking-wider')}
          />
        </label>
        <Button type="submit" className="min-h-14! px-6 text-base" disabled={!code.trim() || lookup.isPending}>
          {lookup.isPending ? t('desk.working') : t('desk.find')}
        </Button>
      </form>
      <div aria-live="polite">
        {lookup.isError && <p className="mt-3 text-base font-bold text-danger">{friendlyMessage(lookup.error)}</p>}
        {result && problem && <p className="mt-3 text-base font-bold text-danger">{t(problem, { name: v ? displayName(v.visitor.name, hide) : '' })}</p>}
        {result && !problem && v && (
          <div role="group" aria-label={t('desk.found')} className="mt-4 flex flex-wrap items-center gap-4 rounded-2xl bg-primary-soft p-4">
            <Avatar name={v.visitor.name} size={48} />
            <div className="mr-auto min-w-0">
              <p className="text-[17px] font-extrabold text-ink">{displayName(v.visitor.name, hide)}</p>
              <p className="text-sm font-semibold text-muted">
                {[v.visitor.company, v.hostName && t('desk.meeting', { host: v.hostName }), result.pass?.number].filter(Boolean).join(' · ')}
              </p>
            </div>
            <Button
              className="min-h-14! px-6 text-base"
              disabled={actions.isPending}
              onClick={() => {
                actions.mutate({ visit: v, action: result.action!, shown: displayName(v.visitor.name, hide) });
                setResult(null);
                setCode('');
              }}
            >
              {t(result.action === 'check_in' ? 'desk.checkIn' : 'desk.checkOut')}
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}

function Desk() {
  const { api } = useSessionApi();
  const org = useOrg();
  const active = useSession((s) => s.orgs.find((o) => o.id === s.orgId));
  const live = useLiveConnected();
  const poll = usePollInterval();
  const now = useNow();
  const day = today(now);
  const [hide, setHide] = useHideSurnames();
  const [search, setSearch] = useState('');
  const [code, setCode] = useState('');
  const [result, setResult] = useState<ScanResult | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const actions = useDeskActions(setDone);
  useWakeLock();

  const summary = useQuery({ queryKey: [org, 'summary'], queryFn: () => api.visits.summary(), refetchInterval: poll, enabled: !!org });
  const arriving = useQuery({
    queryKey: [org, 'visits', 'desk', 'expected', day.day],
    queryFn: async () => (await api.visits.list({ status: 'expected', from: day.from, to: day.to, limit: LIST_LIMIT })).items.sort(byExpected),
    refetchInterval: poll,
    enabled: !!org,
  });
  const onSite = useQuery({
    queryKey: [org, 'visits', 'desk', 'on_site'],
    queryFn: async () => (await api.visits.list({ status: 'on_site', limit: LIST_LIMIT })).items.sort(byOnSite),
    refetchInterval: poll,
    enabled: !!org,
  });

  // Two quiet minutes: clear what the last person typed and the last message.
  const idle = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const reset = () => {
      if (idle.current) clearTimeout(idle.current);
      idle.current = setTimeout(() => {
        setSearch('');
        setCode('');
        setResult(null);
        setDone(null);
      }, IDLE_MS);
    };
    reset();
    window.addEventListener('pointerdown', reset);
    window.addEventListener('keydown', reset);
    return () => {
      if (idle.current) clearTimeout(idle.current);
      window.removeEventListener('pointerdown', reset);
      window.removeEventListener('keydown', reset);
    };
  }, []);

  const site = active?.sites.find((s) => s.id === active.siteId)?.name;
  const s = summary.data;
  return (
    <div className="flex min-h-screen flex-col gap-4 bg-bg p-4 lg:h-screen lg:gap-5 lg:overflow-hidden lg:p-6">
      <header className="navy-surface flex flex-wrap items-center gap-x-6 gap-y-3 rounded-[24px] px-6 py-5">
        <Logo size={44} />
        <div className="mr-auto min-w-0">
          <h1 className="text-[22px] font-extrabold leading-tight sm:truncate sm:text-[26px]">{t('desk.title', { org: active?.name ?? '' })}</h1>
          <p className="text-sm font-semibold text-white/75">
            {[site, live ? t('desk.live') : t('desk.polling')].filter(Boolean).join(' · ')}
          </p>
        </div>
        {s && (
          <p className="rounded-chip border border-white/15 bg-white/8 px-4 py-2 text-base font-bold" aria-live="polite">
            {s.capacity ? t('desk.onSiteOf', { n: s.onSite, cap: s.capacity }) : t('desk.onSite', { n: s.onSite })}
          </p>
        )}
        <div className="sm:text-right">
          <p className="text-[34px] font-bold tabular-nums leading-none tracking-[-0.03em]">{time(now.toISOString())}</p>
          <p className="mt-1 text-sm font-semibold text-white/75">{longDate(now)}</p>
        </div>
      </header>
      <OfflineBanner />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <CodeLookup code={code} setCode={setCode} result={result} setResult={setResult} hide={hide} actions={actions} />
        <Card className="flex flex-col justify-center gap-3 p-5">
          <label>
            <span className="mb-1.5 block text-sm font-bold text-ink-soft">{t('desk.search')}</span>
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('desk.searchPlaceholder')} className={BIG_INPUT} />
          </label>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <div className="flex items-center gap-3">
              <Switch on={hide} label={t('desk.hideSurnames')} onChange={setHide} />
              <span className="text-sm font-bold text-ink-soft">{t('desk.hideSurnames')}</span>
            </div>
            <Link href="/register" className={buttonClass('ghost', 'px-3 text-sm')}>
              {t('header.walkIn')}
            </Link>
            <button
              type="button"
              onClick={() => void document.documentElement.requestFullscreen?.().catch(() => undefined)}
              className={buttonClass('ghost', 'px-3 text-sm')}
            >
              {t('desk.fullScreen')}
            </button>
            <Link href="/" className={buttonClass('ghost', 'ml-auto px-3 text-sm')}>
              {t('desk.exit')}
            </Link>
          </div>
        </Card>
      </div>

      {done && (
        <p role="status" className={cx('rounded-2xl px-5 py-3 text-[17px] font-extrabold', done.tone === 'success' ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger')}>
          {done.text}
        </p>
      )}

      <div className="grid min-h-0 flex-1 gap-5 lg:grid-cols-2">
        <Column title={t('desk.arriving')} kind="arriving" query={arriving} search={search} hide={hide} actions={actions} empty={t('desk.arrivingEmpty')} />
        <Column title={t('desk.onSiteTitle')} kind="onsite" query={onSite} search={search} hide={hide} actions={actions} empty={t('desk.onSiteEmpty')} />
      </div>
    </div>
  );
}

export function FrontDesk() {
  return (
    <Allowed needs="visit.checkInOut">
      <Desk />
    </Allowed>
  );
}
