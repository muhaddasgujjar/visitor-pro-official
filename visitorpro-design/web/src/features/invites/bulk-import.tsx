'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type ChangeEvent } from 'react';

import { friendlyMessage } from '@/api/errors';
import type { ShareMessage } from '@/api/schema';

import { useSession, useSessionApi } from '~/components/providers';
import { Button, Card, cx } from '~/components/ui';
import { t } from '~/i18n';
import { csvLine } from '~/lib/csv';
import { downloadText } from '~/lib/download';
import { dateTime } from '~/lib/format';

import { useDefaultHost } from './invite-form';
import { BULK_COLUMNS, BULK_MAX, parseBulk, runPool, type BulkRow } from './invite-rules';
import { useHosts } from './queries';
import { ShareLink } from './share-link';

/** How many invites go out at once. */
const PARALLEL = 3;

type Outcome = { ok: true; pass: string; share: ShareMessage | null } | { ok: false; message: string };
type Loaded = { rows: BulkRow[]; keys: string[] };

function template(): string {
  const at = new Date(Date.now() + 24 * 3_600_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const when = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())} 10:00`;
  return [BULK_COLUMNS.join(','), csvLine(['Ayesha Khan', '0300 1234567', 'ayesha@example.com', 'Acme Traders', 'Meeting', when, '', 'whatsapp'])].join('\n');
}

export function BulkImport() {
  const { api } = useSessionApi();
  const org = useSession((s) => s.orgId) ?? '';
  const qc = useQueryClient();
  const hosts = useHosts();
  const defaultHost = useDefaultHost();
  const fileRef = useRef<HTMLInputElement>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<Record<number, Outcome>>({});
  const [running, setRunning] = useState(false);

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setOutcomes({});
    const parsed = parseBulk(await file.text(), hosts.data ?? [], defaultHost);
    if (!parsed.ok) {
      setLoaded(null);
      setFileError(t(parsed.message, parsed.params));
      return;
    }
    setFileError(null);
    // One idempotency key per row for the life of this file: sending a row again never books twice.
    setLoaded({ rows: parsed.rows, keys: parsed.rows.map(() => crypto.randomUUID()) });
  }

  async function sendAll() {
    if (!loaded) return;
    const todo = loaded.rows.map((r, i) => ({ r, i })).filter(({ r, i }) => r.input && !outcomes[i]?.ok);
    setRunning(true);
    // Failed rows go again from scratch; rows already sent keep their result.
    setOutcomes((o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v.ok)));
    await runPool(
      todo,
      PARALLEL,
      ({ r, i }) => api.invites.create(r.input!, { idempotencyKey: loaded.keys[i] }),
      (n, res) => {
        const i = todo[n]!.i;
        setOutcomes((o) => ({
          ...o,
          [i]: res.status === 'fulfilled' ? { ok: true, pass: res.value.pass.number, share: res.value.share } : { ok: false, message: friendlyMessage(res.reason) },
        }));
      },
    );
    setRunning(false);
    void qc.invalidateQueries({ queryKey: [org, 'visits'] });
  }

  const ready = loaded?.rows.filter((r) => r.input) ?? [];
  const bad = (loaded?.rows.length ?? 0) - ready.length;
  const results = Object.values(outcomes);
  const sentCount = results.filter((o) => o.ok).length;
  const failed = results.filter((o) => !o.ok).length;
  const pending = ready.length - sentCount;

  return (
    <Card className="p-6">
      <h2 className="text-[17px] font-extrabold">{t('bulk.title')}</h2>
      <p className="mb-4 text-sm font-semibold text-muted">{t('bulk.subtitle', { n: BULK_MAX })}</p>
      <div className="flex flex-wrap gap-3">
        <Button variant="soft" onClick={() => fileRef.current?.click()} disabled={running || hosts.isPending}>
          {t('bulk.choose')}
        </Button>
        <input ref={fileRef} type="file" accept=".csv,text/csv" className="sr-only" aria-label={t('bulk.choose')} onChange={(e) => void onFile(e)} tabIndex={-1} />
        <Button variant="ghost" onClick={() => downloadText('visitorpro-invites.csv', template())}>
          {t('bulk.template')}
        </Button>
        {loaded && !running && (
          <Button
            variant="ghost"
            onClick={() => {
              setLoaded(null);
              setOutcomes({});
            }}
          >
            {t('bulk.clear')}
          </Button>
        )}
      </div>
      {fileError && (
        <p role="alert" className="mt-3 text-sm font-bold text-danger">
          {fileError}
        </p>
      )}
      {loaded && (
        <div className="mt-5">
          <p className="mb-3 text-sm font-bold text-ink-soft" role="status">
            {running
              ? t('bulk.progress', { done: results.length, n: ready.length })
              : results.length
                ? t('bulk.done', { ok: sentCount, failed })
                : t('bulk.summary', { ok: ready.length, bad })}
          </p>
          <div className="max-h-[420px] overflow-auto rounded-control border border-border">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead className="sticky top-0 border-y border-surface-tint bg-row text-[13px] font-semibold text-muted">
                <tr>
                  <th scope="col" className="px-3 py-2.5">{t('bulk.col.row')}</th>
                  <th scope="col" className="px-3 py-2.5">{t('bulk.col.visitor')}</th>
                  <th scope="col" className="px-3 py-2.5">{t('bulk.col.when')}</th>
                  <th scope="col" className="px-3 py-2.5">{t('bulk.col.host')}</th>
                  <th scope="col" className="px-3 py-2.5">{t('bulk.col.result')}</th>
                </tr>
              </thead>
              <tbody>
                {loaded.rows.map((r, i) => {
                  const out = outcomes[i];
                  const host = hosts.data?.find((h) => h.id === r.draft.hostId)?.name;
                  return (
                    <tr key={r.line} className="border-t border-surface-tint align-top font-semibold">
                      <td className="px-3 py-2.5 tabular-nums text-muted">{r.line}</td>
                      <td className="px-3 py-2.5">
                        <p className="font-bold text-ink">{r.draft.name || '—'}</p>
                        <p className="text-xs text-muted">{r.draft.phone}</p>
                      </td>
                      <td className="px-3 py-2.5 tabular-nums text-ink-soft">{r.input ? dateTime(r.input.expectedAt) : r.draft.when || '—'}</td>
                      <td className="px-3 py-2.5 text-ink-soft">{host ?? '—'}</td>
                      <td className={cx('px-3 py-2.5', r.problems.length || (out && !out.ok) ? 'text-danger' : out?.ok ? 'text-success' : 'text-ink-soft')}>
                        {r.problems.length
                          ? r.problems.map((p) => t(p.message, p.params)).join(' ')
                          : out
                            ? out.ok
                              ? out.share
                                ? (
                                    <span className="flex flex-col gap-0.5">
                                      <span>{t('bulk.readyPass', { pass: out.pass })}</span>
                                      <ShareLink share={out.share} compact />
                                    </span>
                                  )
                                : t('bulk.sentPass', { pass: out.pass })
                              : out.message
                            : t('bulk.ready')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {pending > 0 && (
            <Button className="mt-4" onClick={() => void sendAll()} disabled={running}>
              {running
                ? t('bulk.progress', { done: results.length, n: ready.length })
                : failed
                  ? t('bulk.retry')
                  : pending === 1
                    ? t('bulk.sendAll.one')
                    : t('bulk.sendAll.other', { n: pending })}
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}
