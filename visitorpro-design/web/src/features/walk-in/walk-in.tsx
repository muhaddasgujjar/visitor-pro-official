'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';

import type { CreateVisitResponse, Host, Settings } from '@/api/schema';
import { t as appT } from '@/i18n';
import { CONSENT_POLICY_VERSION } from '@/features/visitors/consent';
import { can } from '@/lib/permissions';

import { Field, SelectField } from '~/components/field';
import { useRole, useSession } from '~/components/providers';
import { Avatar, Button, Card, ChipGroup, cx, ErrorState, Loading, StatusChip } from '~/components/ui';
import { useHosts } from '~/features/invites/queries';
import { t } from '~/i18n';
import { time } from '~/lib/format';

import { IssuedPass } from './issued-pass';
import { PhotoField } from './photo-field';
import { useRegisterWalkIn, useWalkInSetup } from './queries';
import {
  blankWalkIn,
  formatIdInput,
  ID_TYPES,
  MAX_OVERRIDE_NOTE,
  overrideNoteValid,
  walkInInput,
  walkInProblems,
  type Stop,
  type WalkInDraft,
  type WalkInProblem,
} from './walk-in-rules';

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <Card className="p-6">
      <h2 className="text-[17px] font-extrabold">{title}</h2>
      {hint && <p className="text-sm font-semibold text-muted">{hint}</p>}
      <div className="mt-5">{children}</div>
    </Card>
  );
}

/** Registration stopped: a possible duplicate, or a watchlist match that only some roles may let in. */
function StopPanel({ stop, busy, note, onNote, onContinue, onBack, onCancel }: {
  stop: Stop;
  busy: boolean;
  note: string;
  onNote: (note: string) => void;
  onContinue: () => void;
  onBack: () => void;
  onCancel: () => void;
}) {
  const role = useRole();
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => panel.current?.focus(), [stop]);
  const watch = stop.kind === 'watchlist';
  const mayOverride = !!role && can(role, 'watchlist.override');
  return (
    <div ref={panel} tabIndex={-1} role="group" aria-labelledby="walk-in-stop" className={cx('rounded-2xl p-5 outline-none', watch ? 'bg-danger-soft' : 'bg-warning-soft')}>
      <h3 id="walk-in-stop" className={cx('text-[17px] font-extrabold', watch ? 'text-danger' : 'text-warning')}>
        {t(watch ? 'walkIn.watch.title' : 'walkIn.dup.title')}
      </h3>
      {stop.kind === 'watchlist' ? (
        <>
          <p className="mt-1 text-sm font-semibold text-ink">{t('walkIn.watch.body', { reason: stop.reason })}</p>
          {mayOverride ? (
            <div className="mt-4">
              <Field label={t('walkIn.watch.note')} hint={t('walkIn.watch.noteHint')} value={note} onChange={(e) => onNote(e.target.value)} maxLength={MAX_OVERRIDE_NOTE} autoComplete="off" />
            </div>
          ) : (
            <p className="mt-2 mb-4 text-sm font-bold text-ink">{t('walkIn.watch.call')}</p>
          )}
        </>
      ) : (
        <>
          <p className="mt-1 text-sm font-semibold text-ink">{t('walkIn.dup.body')}</p>
          <ul className="my-4 divide-y divide-surface-tint rounded-control bg-surface">
            {stop.visits.map((v) => (
              <li key={v.id} className="flex items-center gap-3 px-3.5 py-3">
                <Avatar name={v.visitor.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">{v.visitor.name}</p>
                  <p className="truncate text-xs font-semibold text-muted">{[v.visitor.company, v.hostName, time(v.inAt ?? v.expectedAt)].filter(Boolean).join(' · ')}</p>
                </div>
                <StatusChip status={v.status} />
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="flex flex-wrap gap-2.5">
        {watch
          ? mayOverride && (
              <Button disabled={busy || !overrideNoteValid(note)} onClick={onContinue}>
                {busy ? t('walkIn.submitting') : t('walkIn.watch.go')}
              </Button>
            )
          : (
              <Button disabled={busy} onClick={onContinue}>
                {busy ? t('walkIn.submitting') : t('walkIn.dup.go')}
              </Button>
            )}
        <Button variant="soft" disabled={busy} onClick={onBack}>
          {t('walkIn.back')}
        </Button>
        {watch && (
          <Button variant="ghost" disabled={busy} onClick={onCancel}>
            {t('walkIn.cancel')}
          </Button>
        )}
      </div>
    </div>
  );
}

function WalkInForm({ settings, purposes, hosts, onIssued, onCancel }: {
  settings: Settings;
  purposes: string[];
  hosts: Host[];
  onIssued: (r: CreateVisitResponse) => void;
  onCancel: () => void;
}) {
  const me = useSession((s) => s.user?.id);
  const orgName = useSession((s) => s.orgs.find((o) => o.id === s.orgId)?.name ?? '');
  // Staff usually host their own walk-ins, as in the mobile app.
  const [d, setDraft] = useState<WalkInDraft>(() => blankWalkIn(hosts.some((h) => h.id === me) ? me! : ''));
  const [problems, setProblems] = useState<WalkInProblem[]>([]);
  const [stop, setStop] = useState<Stop | null>(null);
  const [note, setNote] = useState('');
  const [key, setKey] = useState(() => crypto.randomUUID());
  const register = useRegisterWalkIn();
  const form = useRef<HTMLFormElement>(null);

  // After a refused submit, go to the first field that needs attention.
  const [refused, setRefused] = useState(0);
  useEffect(() => {
    if (refused) form.current?.querySelector<HTMLElement>('[aria-invalid="true"],[data-invalid]')?.focus();
  }, [refused]);

  const change = (patch: Partial<WalkInDraft>) => {
    setDraft({ ...d, ...patch });
    setProblems((p) => p.filter((x) => !(x.field in patch)));
    setStop(null);
    setNote('');
    setKey(crypto.randomUUID());
    register.reset();
  };
  const errorFor = (field: keyof WalkInDraft) => {
    const p = problems.find((x) => x.field === field);
    return p ? t(p.message) : null;
  };

  function send(cleared: boolean) {
    register.mutate(
      { input: walkInInput(d, settings, stop?.kind === 'watchlist' ? note : undefined), idPhoto: d.idPhoto, photo: settings.photoPolicy === 'off' ? null : d.photo, cleared, key },
      { onSuccess: (r) => ('issued' in r ? onIssued(r.issued) : setStop(r.stop)) },
    );
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    // Enter in a field while a warning is open must not skip the warning.
    if (stop || register.isPending) return;
    const found = walkInProblems(d, settings);
    setProblems(found);
    if (found.length) setRefused((n) => n + 1);
    else send(false);
  }

  const busy = register.isPending;
  const idTypeLabel = t('walkIn.idType');
  return (
    <form ref={form} onSubmit={onSubmit} noValidate>
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
        <fieldset disabled={busy} className="contents">
          <div className="grid grid-cols-1 gap-5">
            <Section title={t('walkIn.visitor')} hint={t('walkIn.visitorHint')}>
              <div className="grid gap-x-4 sm:grid-cols-2">
                <Field label={t('walkIn.name')} value={d.name} onChange={(e) => change({ name: e.target.value })} error={errorFor('name')} maxLength={120} autoComplete="off" spellCheck={false} />
                <Field label={t('walkIn.phone')} value={d.phone} onChange={(e) => change({ phone: e.target.value })} error={errorFor('phone')} hint={t('walkIn.phoneHint')} inputMode="tel" maxLength={40} autoComplete="off" />
                <Field label={t('walkIn.company')} value={d.company} onChange={(e) => change({ company: e.target.value })} maxLength={120} autoComplete="off" />
                <SelectField label={t('walkIn.host')} value={d.hostId} onChange={(e) => change({ hostId: e.target.value })} error={errorFor('hostId')}>
                  <option value="">{t('walkIn.hostPick')}</option>
                  {hosts.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </SelectField>
                <SelectField label={t('walkIn.purpose')} value={d.purpose} onChange={(e) => change({ purpose: e.target.value })} error={errorFor('purpose')}>
                  <option value="">{t('walkIn.purposePick')}</option>
                  {purposes.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </SelectField>
              </div>
            </Section>
            {settings.photoPolicy !== 'off' && (
              <Section title={t('walkIn.photo')}>
                <PhotoField
                  label={t('walkIn.photo')}
                  labelHidden
                  hint={t(settings.photoPolicy === 'required' ? 'walkIn.photoRequired' : 'walkIn.photoOptional')}
                  facing="user"
                  value={d.photo}
                  onChange={(photo) => change({ photo })}
                  error={errorFor('photo')}
                />
              </Section>
            )}
          </div>
        </fieldset>
        <div className="grid grid-cols-1 gap-5">
          <fieldset disabled={busy} className="contents">
            <Section title={t('walkIn.id')} hint={t(settings.requireIdScan ? 'walkIn.idRequired' : 'walkIn.idOptional')}>
              <p className="mb-1.5 text-sm font-bold text-ink-soft" aria-hidden>
                {idTypeLabel}
              </p>
              <div className="mb-4">
                <ChipGroup label={idTypeLabel} options={ID_TYPES} value={d.idType} onChange={(idType) => idType !== d.idType && change({ idType, idNumber: '' })} labelFor={(v) => t(`visit.idType.${v}`)} />
              </div>
              <Field
                label={t('walkIn.idNumber')}
                value={d.idNumber}
                onChange={(e) => change({ idNumber: formatIdInput(d.idType, e.target.value) })}
                error={errorFor('idNumber')}
                inputMode={d.idType === 'cnic' ? 'numeric' : 'text'}
                placeholder={d.idType === 'cnic' ? '12345-1234567-1' : undefined}
                maxLength={40}
                // Nothing keeps the number: no autofill, and no browser spell-check service.
                autoComplete="off"
                spellCheck={false}
              />
              <PhotoField label={t('walkIn.idPhoto')} hint={t('walkIn.idPhotoHint')} facing="environment" value={d.idPhoto} onChange={(idPhoto) => change({ idPhoto })} error={errorFor('idPhoto')} />
            </Section>
          </fieldset>
          <Section title={t(settings.consent ? 'walkIn.consent' : 'walkIn.finish')} hint={settings.consent ? t('walkIn.consentHint') : undefined}>
            {settings.consent && (
              <fieldset disabled={busy} className="mb-5">
                {/* The same words and version as the mobile app: what was accepted is stored by version. */}
                <p className="rounded-2xl border border-border bg-row p-4 text-sm leading-relaxed text-ink">{appT('register.consentText', { org: orgName })}</p>
                <label className="mt-3 flex min-h-touch cursor-pointer items-center gap-3 text-[15px] font-bold">
                  <input
                    type="checkbox"
                    checked={d.consent}
                    onChange={(e) => change({ consent: e.target.checked })}
                    aria-invalid={errorFor('consent') ? true : undefined}
                    aria-describedby="walk-in-consent"
                    className="h-5 w-5 flex-none accent-primary"
                  />
                  {appT('register.consentCheck')}
                </label>
                <p id="walk-in-consent" className={cx('text-xs', errorFor('consent') ? 'font-bold text-danger' : 'font-semibold text-muted')}>
                  {errorFor('consent') ?? appT('register.consentVersion', { version: CONSENT_POLICY_VERSION })}
                </p>
              </fieldset>
            )}
            {register.isError && <ErrorState error={register.error} className="mb-3 p-2" />}
            {stop ? (
              <StopPanel
                stop={stop}
                busy={busy}
                note={note}
                onNote={(v) => {
                  setNote(v);
                  setKey(crypto.randomUUID());
                }}
                onContinue={() => send(true)}
                onBack={() => {
                  setStop(null);
                  setNote('');
                  setKey(crypto.randomUUID());
                }}
                onCancel={onCancel}
              />
            ) : (
              <>
                {problems.length > 0 && (
                  <p role="alert" className="mb-3 text-sm font-bold text-danger">
                    {t('walkIn.err.summary')}
                  </p>
                )}
                <Button type="submit" className="min-h-14! w-full text-base" disabled={busy}>
                  {busy ? t('walkIn.submitting') : t('walkIn.submit')}
                </Button>
              </>
            )}
          </Section>
        </div>
      </div>
    </form>
  );
}

function Desk() {
  const { settings, playbook } = useWalkInSetup();
  const hosts = useHosts();
  // Each registration is a fresh form: nothing about the last visitor stays on the page.
  const [turn, setTurn] = useState(0);
  const [issued, setIssued] = useState<CreateVisitResponse | null>(null);
  const next = () => {
    setIssued(null);
    setTurn((n) => n + 1);
  };

  if (issued) return <IssuedPass result={issued} onAnother={next} />;
  if (settings.data && playbook.data && hosts.data) {
    return <WalkInForm key={turn} settings={settings.data} purposes={playbook.data.playbook.purposes} hosts={hosts.data} onIssued={setIssued} onCancel={next} />;
  }
  const failed = settings.error ?? playbook.error ?? hosts.error;
  return (
    <Card>
      {failed ? <ErrorState error={failed} onRetry={() => [settings, playbook, hosts].forEach((q) => q.isError && void q.refetch())} /> : <Loading />}
    </Card>
  );
}

/** Registers a visitor who came without an invite. Switching organization starts over. */
export function WalkIn() {
  const org = useSession((s) => s.orgId);
  return <Desk key={org} />;
}
