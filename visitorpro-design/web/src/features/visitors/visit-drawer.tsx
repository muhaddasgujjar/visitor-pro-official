'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

import { grantFor } from '@/lib/permissions';

import { useRole } from '~/components/providers';
import { Avatar, Button, ErrorState, Loading, StatusChip } from '~/components/ui';
import { t } from '~/i18n';
import { dateTime } from '~/lib/format';

import { useRevealId, useVisitDetail } from './queries';

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-t border-surface-tint py-2.5 text-sm">
      <dt className="font-bold text-muted">{label}</dt>
      <dd className="text-right font-semibold text-ink">{children}</dd>
    </div>
  );
}

/**
 * One visit in a side panel. The ID stays masked until "Show full ID", which calls the audited
 * reveal endpoint; the full number lives only in this panel's state and goes when it closes.
 */
/** Keyed by visit in the parent, so a different visit never shows the last one's number. */
export function VisitDrawer({ visitId, onClose }: { visitId: string; onClose: () => void }) {
  const detail = useVisitDetail(visitId);
  const reveal = useRevealId();
  const role = useRole();
  const [revealed, setRevealed] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const opener = useRef<Element | null>(null);

  useEffect(() => {
    opener.current = document.activeElement;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      // Focus goes back to the row that opened the panel.
      if (opener.current instanceof HTMLElement) opener.current.focus();
    };
  }, [onClose]);

  const v = detail.data;
  const mayReveal = !!role && grantFor(role, 'id.view') !== 'none';

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-ink/30" aria-hidden onClick={onClose} />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="visit-drawer-title"
        className="relative flex h-full w-full max-w-[460px] flex-col overflow-y-auto bg-surface p-6 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 id="visit-drawer-title" className="text-lg font-extrabold">
            {t('visit.title')}
          </h2>
          <Button ref={closeRef} variant="ghost" onClick={onClose}>
            {t('visit.close')}
          </Button>
        </div>
        {detail.isPending ? (
          <Loading />
        ) : detail.isError || !v ? (
          <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />
        ) : (
          <>
            <div className="mb-4 flex items-center gap-3">
              <Avatar name={v.visitor.name} size={48} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-extrabold">{v.visitor.name}</p>
                {v.visitor.company && <p className="truncate text-sm font-semibold text-muted">{v.visitor.company}</p>}
              </div>
              <StatusChip status={v.status} />
            </div>
            <dl>
              <Row label={t('visit.phone')}>{v.visitor.phone}</Row>
              <Row label={t('visit.host')}>{v.hostName ?? '—'}</Row>
              <Row label={t('visit.purpose')}>{v.purpose}</Row>
              <Row label={t('visit.expected')}>{dateTime(v.expectedAt)}</Row>
              <Row label={t('visit.in')}>{dateTime(v.inAt)}</Row>
              <Row label={t('visit.out')}>{dateTime(v.outAt)}</Row>
              <Row label={t('visit.pass')}>{v.pass ? t('visit.passValid', { number: v.pass.number, time: dateTime(v.pass.validTo) }) : (v.passNumber ?? '—')}</Row>
              {v.equipment.length > 0 && <Row label={t('visit.equipment')}>{v.equipment.map((e) => e.number).join(', ')}</Row>}
              <Row label={t('visit.id')}>
                {v.visitor.idType && v.visitor.idNumberMasked ? (
                  <span className="tabular-nums">
                    {t(`visit.idType.${v.visitor.idType}`)} <span data-testid="visit-id">{revealed ?? v.visitor.idNumberMasked}</span>
                  </span>
                ) : (
                  t('visit.noId')
                )}
              </Row>
            </dl>
            {mayReveal && v.visitor.idNumberMasked && (
              <div className="mt-3 flex flex-col gap-2">
                <Button
                  variant="soft"
                  disabled={reveal.isPending}
                  aria-describedby="reveal-hint"
                  onClick={() =>
                    revealed
                      ? setRevealed(null)
                      : reveal.mutate(v.id, {
                          onSuccess: (r) => setRevealed(r.idNumber),
                        })
                  }
                >
                  {revealed ? t('visit.hideId') : t('visit.revealId')}
                </Button>
                <p id="reveal-hint" className="text-xs font-semibold text-muted">
                  {revealed ? t('visit.revealed') : t('visit.revealHint')}
                </p>
                {reveal.isError && <ErrorState error={reveal.error} className="p-2" />}
              </div>
            )}
            <h3 className="mt-6 mb-2 text-sm font-extrabold uppercase tracking-[.6px] text-muted">{t('visit.timeline')}</h3>
            <ol className="flex flex-col gap-2">
              {v.timeline.map((e, i) => (
                <li key={`${e.type}-${e.at}-${i}`} className="rounded-[14px] bg-surface-tint px-3.5 py-2.5 text-sm">
                  <p className="font-bold text-ink">{t(`visit.event.${e.type}`)}</p>
                  <p className="text-xs font-semibold text-muted">
                    {dateTime(e.at)}
                    {e.byName ? ` · ${t('visit.by', { name: e.byName })}` : ''}
                    {e.gateName ? ` · ${t('visit.gate', { gate: e.gateName })}` : ''}
                  </p>
                </li>
              ))}
            </ol>
          </>
        )}
      </aside>
    </div>
  );
}
