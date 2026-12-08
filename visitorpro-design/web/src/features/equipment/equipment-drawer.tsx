'use client';

import { useState, type FormEvent } from 'react';

import type { EquipmentPass } from '@/api/schema';
import { can, grantFor } from '@/lib/permissions';

import { DetailRow, Drawer } from '~/components/drawer';
import { useRole } from '~/components/providers';
import { Button, ErrorState, Loading } from '~/components/ui';
import { t } from '~/i18n';
import { dateTime } from '~/lib/format';

import { useEquipmentPass, useReopen, useRevealDriverId } from './queries';
import { EquipmentStatusTag } from './status';

/**
 * One equipment pass. The driver's CNIC stays masked until "Show full ID", which calls the audited
 * reveal endpoint; the number lives only in this panel's state. Admins can re-open a closed pass.
 */
export function EquipmentDrawer({ passId, onClose }: { passId: string; onClose: () => void }) {
  const pass = useEquipmentPass(passId);
  const p = pass.data;
  return (
    <Drawer title={t('equipment.detail')} onClose={onClose}>
      {pass.isPending ? (
        <Loading />
      ) : pass.isError || !p ? (
        <ErrorState error={pass.error} onRetry={() => void pass.refetch()} />
      ) : (
        <PassDetails p={p} />
      )}
    </Drawer>
  );
}

function PassDetails({ p }: { p: EquipmentPass }) {
  const role = useRole();
  const reveal = useRevealDriverId();
  const [revealed, setRevealed] = useState<string | null>(null);
  const [reopened, setReopened] = useState(false);
  const mayReveal = !!role && grantFor(role, 'id.view') !== 'none';
  const mayReopen = !!role && can(role, 'equipment.reopen') && p.status !== 'out_on_site';

  return (
    <>
      <div className="mb-4 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-lg font-extrabold tabular-nums">{p.number}</p>
          <p className="truncate text-sm font-semibold text-muted">
            {p.plate} · {p.vehicleType} · {t(`equipment.direction.${p.direction}`)}
          </p>
        </div>
        <EquipmentStatusTag status={p.status} />
      </div>
      <dl>
        <DetailRow label={t('equipment.col.driver')}>{p.driverName}</DetailRow>
        <DetailRow label={t('equipment.driverId')}>
          <span data-testid="driver-id" className="tabular-nums">
            {revealed ?? p.driverIdMasked}
          </span>
        </DetailRow>
        <DetailRow label={t('equipment.phone')}>{p.phone}</DetailRow>
        <DetailRow label={t('equipment.people')}>{p.people}</DetailRow>
        {p.helper && <DetailRow label={t('equipment.helper')}>{p.helper}</DetailRow>}
        <DetailRow label={t('equipment.purpose')}>{p.purpose}</DetailRow>
        {p.visitName && <DetailRow label={t('equipment.visit')}>{p.visitName}</DetailRow>}
        <DetailRow label={t('equipment.issuedBy')}>{t('equipment.issuedByValue', { time: dateTime(p.createdAt), name: p.createdByName })}</DetailRow>
        {p.closedAt && <DetailRow label={t('equipment.closed')}>{dateTime(p.closedAt)}</DetailRow>}
        {p.endOfDayFlaggedAt && <DetailRow label={t('equipment.endOfDay')}>{dateTime(p.endOfDayFlaggedAt)}</DetailRow>}
        {p.note && <DetailRow label={t('equipment.note')}>{p.note}</DetailRow>}
      </dl>

      {mayReveal && (
        <div className="mt-3 flex flex-col gap-2">
          <Button
            variant="soft"
            disabled={reveal.isPending}
            aria-describedby="driver-reveal-hint"
            onClick={() => (revealed ? setRevealed(null) : reveal.mutate(p.id, { onSuccess: (r) => setRevealed(r.idNumber) }))}
          >
            {revealed ? t('visit.hideId') : t('visit.revealId')}
          </Button>
          <p id="driver-reveal-hint" className="text-xs font-semibold text-muted">
            {revealed ? t('visit.revealed') : t('visit.revealHint')}
          </p>
          {reveal.isError && <ErrorState error={reveal.error} className="p-2" />}
        </div>
      )}

      <h3 className="mt-6 mb-2 text-sm font-extrabold uppercase tracking-[.6px] text-muted">{t('equipment.items')}</h3>
      <table className="w-full text-left text-sm">
        <thead className="text-xs font-bold text-muted">
          <tr>
            <th scope="col" className="py-1.5">{t('equipment.item')}</th>
            <th scope="col" className="py-1.5 text-right">{t('equipment.expected')}</th>
            <th scope="col" className="py-1.5 text-right">{t('equipment.returned')}</th>
          </tr>
        </thead>
        <tbody>
          {p.items.map((i) => {
            const short = i.qtyReturned !== null && i.qtyReturned < i.qtyExpected;
            return (
              <tr key={i.id} className="border-t border-surface-tint font-semibold">
                <td className="py-2">{i.name}</td>
                <td className="py-2 text-right tabular-nums">{i.qtyExpected}</td>
                <td className={`py-2 text-right tabular-nums ${short ? 'text-danger' : ''}`}>{i.qtyReturned ?? '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <h3 className="mt-6 mb-2 text-sm font-extrabold uppercase tracking-[.6px] text-muted">{t('equipment.returns')}</h3>
      {p.returns.length === 0 ? (
        <p className="text-sm font-semibold text-muted">{t('equipment.noReturns')}</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {p.returns.map((r, i) => {
            const failed = r.vehicleChecks.filter((ok) => !ok).length;
            return (
              <li key={`${r.at}-${i}`} className="rounded-[14px] bg-surface-tint px-3.5 py-2.5 text-sm">
                <p className="font-bold text-ink">{t('equipment.returnBy', { time: dateTime(r.at), name: r.byName })}</p>
                <p className={`text-xs font-semibold ${failed ? 'text-danger' : 'text-muted'}`}>
                  {failed ? t('equipment.checksFailed', { n: failed }) : t('equipment.checksOk')}
                  {r.partial ? ` · ${t('equipment.partial')}` : ''}
                </p>
                {r.driverName && <p className="text-xs font-semibold text-muted">{t('equipment.driverChanged', { name: r.driverName })}</p>}
                {r.note && <p className="mt-1 text-xs font-semibold text-ink-soft">{r.note}</p>}
              </li>
            );
          })}
        </ol>
      )}

      {reopened && (
        <p role="status" className="mt-6 rounded-[14px] bg-success-soft px-4 py-3 text-sm font-semibold text-success">
          {t('equipment.reopened')}
        </p>
      )}
      {mayReopen && <Reopen passId={p.id} onDone={() => setReopened(true)} />}
    </>
  );
}

function Reopen({ passId, onDone }: { passId: string; onDone: () => void }) {
  const reopen = useReopen();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [missing, setMissing] = useState(false);
  const [key] = useState(() => crypto.randomUUID());

  if (!open) {
    return (
      <Button variant="soft" className="mt-6" onClick={() => setOpen(true)}>
        {t('equipment.reopen')}
      </Button>
    );
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!reason.trim()) {
      setMissing(true);
      return;
    }
    reopen.mutate({ passId, reason: reason.trim(), key }, { onSuccess: onDone });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="mt-6 flex flex-col gap-2 rounded-[18px] border border-border p-4">
      <label htmlFor="reopen-reason" className="text-sm font-bold text-ink-soft">
        {t('equipment.reopenReason')}
      </label>
      <textarea
        id="reopen-reason"
        value={reason}
        maxLength={500}
        rows={3}
        aria-invalid={missing || undefined}
        aria-describedby="reopen-hint"
        onChange={(e) => {
          setReason(e.target.value);
          setMissing(false);
        }}
        className="rounded-[14px] border border-border-strong px-3.5 py-2.5 text-[15px] font-semibold text-ink outline-none focus:border-primary aria-[invalid=true]:border-danger"
      />
      <p id="reopen-hint" className={`text-xs font-semibold ${missing ? 'text-danger' : 'text-muted'}`}>
        {missing ? t('equipment.reopenNeedReason') : t('equipment.reopenHint')}
      </p>
      {reopen.isError && <ErrorState error={reopen.error} className="p-2" />}
      <div className="flex gap-2">
        <Button type="submit" disabled={reopen.isPending}>
          {t('equipment.reopenConfirm')}
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          {t('common.cancel')}
        </Button>
      </div>
    </form>
  );
}
