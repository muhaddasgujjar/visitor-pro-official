'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';

import type { AddWatchlistInput, WatchlistEntry, WatchlistReason } from '@/api/schema';

import { Field, SelectField } from '~/components/field';
import { useSession, useSessionApi } from '~/components/providers';
import { Button, Card, Empty, ErrorState, Loading } from '~/components/ui';
import { t } from '~/i18n';
import { dateTime } from '~/lib/format';

import { REASONS, checkWatch, type WatchDraft, type WatchProblem } from './watchlist-rules';

function useOrg() {
  return useSession((s) => s.orgId) ?? '';
}

function useWatchlist() {
  const { api } = useSessionApi();
  const org = useOrg();
  return useQuery({ queryKey: [org, 'watchlist'], queryFn: () => api.watchlist.list({ limit: 100 }), enabled: !!org });
}

function useWatchMutation<V>(fn: (v: V) => Promise<unknown>) {
  const org = useOrg();
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSettled: () => void qc.invalidateQueries({ queryKey: [org, 'watchlist'] }) });
}

const BLANK: WatchDraft = { name: '', idNumber: '', reason: 'banned', note: '' };

function AddEntry() {
  const { api } = useSessionApi();
  const add = useWatchMutation(({ input, key }: { input: AddWatchlistInput; key: string }) => api.watchlist.add(input, { idempotencyKey: key }));
  const [d, setD] = useState<WatchDraft>(BLANK);
  const [problems, setProblems] = useState<WatchProblem[]>([]);
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [done, setDone] = useState(false);

  const set = (field: keyof WatchDraft) => (value: string) => {
    setD({ ...d, [field]: value });
    setProblems((p) => p.filter((x) => x.field !== field && !(field === 'idNumber' && x.message === 'watchlist.err.who')));
    setDone(false);
    setKey(crypto.randomUUID());
  };
  const errorFor = (field: keyof WatchDraft) => {
    const p = problems.find((x) => x.field === field);
    return p ? t(p.message) : null;
  };

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const { input, problems: found } = checkWatch(d);
    setProblems(found);
    if (!input) return;
    add.mutate(
      { input, key },
      {
        onSuccess: () => {
          setD(BLANK);
          setDone(true);
          setKey(crypto.randomUUID());
        },
      },
    );
  }

  return (
    <Card className="p-6">
      <h2 className="text-[17px] font-extrabold">{t('watchlist.add.title')}</h2>
      <p className="mb-5 text-sm font-semibold text-muted">{t('watchlist.add.subtitle')}</p>
      <form onSubmit={onSubmit} noValidate>
        <Field label={t('watchlist.name')} value={d.name} onChange={(e) => set('name')(e.target.value)} error={errorFor('name')} maxLength={120} autoComplete="off" />
        <Field
          label={t('watchlist.idNumber')}
          value={d.idNumber}
          onChange={(e) => set('idNumber')(e.target.value)}
          error={errorFor('idNumber')}
          hint={t('watchlist.idHint')}
          maxLength={40}
          autoComplete="off"
        />
        <SelectField label={t('watchlist.reason')} value={d.reason} onChange={(e) => set('reason')(e.target.value as WatchlistReason)}>
          {REASONS.map((r) => (
            <option key={r} value={r}>
              {t(`watchlist.reason.${r}`)}
            </option>
          ))}
        </SelectField>
        <Field label={t('watchlist.note')} value={d.note} onChange={(e) => set('note')(e.target.value)} error={errorFor('note')} hint={t('watchlist.noteHint')} maxLength={500} />
        {add.isError && <ErrorState error={add.error} className="mb-3 p-2" />}
        {done && (
          <p role="status" className="mb-3 rounded-control bg-success-soft px-4 py-3 text-sm font-semibold text-success">
            {t('watchlist.added')}
          </p>
        )}
        <Button type="submit" disabled={add.isPending}>
          {add.isPending ? t('watchlist.adding') : t('watchlist.add')}
        </Button>
      </form>
    </Card>
  );
}

function EntryRow({ w }: { w: WatchlistEntry }) {
  const { api } = useSessionApi();
  const remove = useWatchMutation((id: string) => api.watchlist.remove(id, { idempotencyKey: crypto.randomUUID() }));
  const [confirming, setConfirming] = useState(false);
  const who = w.name ?? w.idNumberMasked ?? '';
  return (
    <tr className="border-t border-surface-tint align-middle font-semibold">
      <td className="px-5 py-3">
        <p className="font-bold text-ink">{w.name ?? <span className="text-muted">{t('watchlist.noName')}</span>}</p>
        {w.idNumberMasked && <p className="text-xs tabular-nums text-muted">{w.idNumberMasked}</p>}
      </td>
      <td className="px-3 py-3 text-ink-soft">
        <p>{w.reasonCode === 'other' ? t('watchlist.reason.other') : t(`watchlist.reason.${w.reasonCode}`)}</p>
        {w.note && <p className="text-xs text-muted">{w.note}</p>}
      </td>
      <td className="px-3 py-3 text-xs text-ink-soft">{t('watchlist.addedBy', { time: dateTime(w.createdAt), name: w.createdByName })}</td>
      <td className="px-5 py-3">
        {confirming ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-ink">{t('watchlist.removeConfirm', { who })}</span>
            <Button variant="soft" className="min-h-10 px-3 text-sm text-danger!" disabled={remove.isPending} onClick={() => remove.mutate(w.id)}>
              {t('watchlist.removeYes')}
            </Button>
            <Button variant="ghost" className="min-h-10 px-3 text-sm" onClick={() => setConfirming(false)}>
              {t('common.cancel')}
            </Button>
          </div>
        ) : (
          <Button variant="ghost" className="min-h-10 px-3 text-sm text-danger!" onClick={() => setConfirming(true)}>
            {t('watchlist.remove')}
          </Button>
        )}
        {remove.isError && <ErrorState error={remove.error} className="items-start p-0 pt-2 text-left" />}
      </td>
    </tr>
  );
}

function Entries() {
  const list = useWatchlist();
  const items = list.data?.items ?? [];
  return (
    <Card className="overflow-hidden">
      <h2 className="p-5 pb-3 text-[17px] font-extrabold">{t('watchlist.list')}</h2>
      {list.isPending ? (
        <Loading />
      ) : list.isError && !list.data ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : items.length === 0 ? (
        <Empty>{t('watchlist.empty')}</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead className="border-y border-surface-tint bg-row text-[13px] font-semibold text-muted">
              <tr>
                <th scope="col" className="px-5 py-3">{t('watchlist.col.who')}</th>
                <th scope="col" className="px-3 py-3">{t('watchlist.col.reason')}</th>
                <th scope="col" className="px-3 py-3">{t('watchlist.col.added')}</th>
                <th scope="col" className="px-5 py-3">
                  <span className="sr-only">{t('team.col.actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((w) => (
                <EntryRow key={w.id} w={w} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export function Watchlist() {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[400px_minmax(0,1fr)]">
      <AddEntry />
      <Entries />
    </div>
  );
}
