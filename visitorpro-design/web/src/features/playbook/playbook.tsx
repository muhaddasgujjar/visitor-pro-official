'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

import type { OrgPlaybook } from '@/api/schema';
import type { Scenario } from '@/features/playbooks/types';

import { useSession, useSessionApi } from '~/components/providers';
import { Button, Card, cx, ErrorState, Loading, Switch, Tag } from '~/components/ui';
import { t } from '~/i18n';
import { dateTime } from '~/lib/format';

import { checkPlaybook, draftOf, LIMITS, newScenario, sameDraft, type PlaybookDraft, type PlaybookProblem } from './playbook-rules';

const INPUT =
  'min-h-10 w-full rounded-[12px] border border-border-strong bg-surface px-3 text-sm font-semibold text-ink outline-none placeholder:text-muted-light focus:border-primary aria-[invalid=true]:border-danger';

function useOrg() {
  return useSession((s) => s.orgId) ?? '';
}

function usePlaybook() {
  const { api } = useSessionApi();
  const org = useOrg();
  return useQuery({ queryKey: [org, 'playbook'], queryFn: () => api.playbook.get(), enabled: !!org });
}

function usePlaybookWrite<V>(fn: (v: V) => Promise<OrgPlaybook>) {
  const org = useOrg();
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: (data) => qc.setQueryData([org, 'playbook'], data) });
}

function Section({ title, hint, children, action }: { title: string; hint?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <Card className="p-5">
      <div className="mb-4 flex flex-wrap items-start gap-3">
        <div className="mr-auto">
          <h2 className="text-lg font-extrabold">{title}</h2>
          {hint && <p className="text-sm font-semibold text-muted">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </Card>
  );
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="flex h-10 w-10 flex-none items-center justify-center rounded-[12px] text-muted hover:bg-danger-soft hover:text-danger">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
        <path d="M6 6l12 12M18 6 6 18" />
      </svg>
    </button>
  );
}

/** A list of short lines (purposes, checklist items), each with its own label for screen readers. */
function LineList({ items, onChange, max, itemLabel, addLabel, placeholder }: { items: string[]; onChange: (v: string[]) => void; max: number; itemLabel: (n: number) => string; addLabel: string; placeholder?: string }) {
  return (
    <div className="flex flex-col gap-2">
      {items.map((value, i) => (
        <div key={i} className="flex items-center gap-2">
          <input
            aria-label={itemLabel(i + 1)}
            value={value}
            maxLength={120}
            placeholder={placeholder}
            aria-invalid={value.trim() === '' ? true : undefined}
            onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))}
            className={INPUT}
          />
          <RemoveButton label={t('playbook.remove', { name: value || itemLabel(i + 1) })} onClick={() => onChange(items.filter((_, j) => j !== i))} />
        </div>
      ))}
      {items.length < max && (
        <Button variant="ghost" className="min-h-10 self-start px-3 text-sm" onClick={() => onChange([...items, ''])}>
          + {addLabel}
        </Button>
      )}
    </div>
  );
}

function ScenarioCard({ s, index, count, onChange, onMove, onRemove }: { s: Scenario; index: number; count: number; onChange: (s: Scenario) => void; onMove: (by: -1 | 1) => void; onRemove: () => void }) {
  const name = s.name.trim() || t('playbook.scenario.untitled', { n: index + 1 });
  return (
    <fieldset className="rounded-[18px] border border-border p-4">
      <legend className="px-1 text-sm font-extrabold text-ink">{name}</legend>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="flex flex-col gap-1 text-xs font-bold text-muted">
          {t('playbook.scenario.name')}
          <input value={s.name} maxLength={60} aria-invalid={s.name.trim() === '' ? true : undefined} onChange={(e) => onChange({ ...s, name: e.target.value })} className={INPUT} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-bold text-muted">
          {t('playbook.scenario.description')}
          <input value={s.description} maxLength={160} onChange={(e) => onChange({ ...s, description: e.target.value })} className={INPUT} />
        </label>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <Switch on={s.equipmentPass} label={t('playbook.scenario.equipment', { name })} onChange={(on) => onChange({ ...s, equipmentPass: on })} />
        <span className="text-sm font-semibold text-ink-soft">{t('playbook.scenario.equipmentHint')}</span>
      </div>

      <p className="mb-2 mt-4 text-xs font-extrabold uppercase tracking-[.6px] text-muted">{t('playbook.scenario.fields')}</p>
      <div className="flex flex-col gap-2">
        {s.fields.map((f, i) => (
          <div key={i} className="flex items-center gap-2">
            <input
              aria-label={t('playbook.field.label', { n: i + 1, name })}
              value={f.label}
              maxLength={40}
              placeholder={t('playbook.field.labelPlaceholder')}
              aria-invalid={f.label.trim() === '' ? true : undefined}
              onChange={(e) => onChange({ ...s, fields: s.fields.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })}
              className={INPUT}
            />
            <input
              aria-label={t('playbook.field.example', { n: i + 1, name })}
              value={f.placeholder}
              maxLength={60}
              placeholder={t('playbook.field.examplePlaceholder')}
              onChange={(e) => onChange({ ...s, fields: s.fields.map((x, j) => (j === i ? { ...x, placeholder: e.target.value } : x)) })}
              className={INPUT}
            />
            <RemoveButton label={t('playbook.remove', { name: f.label || t('playbook.field.label', { n: i + 1, name }) })} onClick={() => onChange({ ...s, fields: s.fields.filter((_, j) => j !== i) })} />
          </div>
        ))}
        {s.fields.length < LIMITS.fields && (
          <Button variant="ghost" className="min-h-10 self-start px-3 text-sm" onClick={() => onChange({ ...s, fields: [...s.fields, { label: '', placeholder: '' }] })}>
            + {t('playbook.field.add')}
          </Button>
        )}
      </div>

      <p className="mb-2 mt-4 text-xs font-extrabold uppercase tracking-[.6px] text-muted">{t('playbook.scenario.checklist')}</p>
      <LineList
        items={s.checklist}
        onChange={(checklist) => onChange({ ...s, checklist })}
        max={LIMITS.checklist}
        itemLabel={(n) => t('playbook.check.label', { n, name })}
        addLabel={t('playbook.check.add')}
      />

      <div className="mt-4 flex flex-wrap gap-2 border-t border-surface-tint pt-3">
        <Button variant="ghost" className="min-h-10 px-3 text-sm" disabled={index === 0} onClick={() => onMove(-1)} aria-label={t('playbook.scenario.up', { name })}>
          {t('playbook.up')}
        </Button>
        <Button variant="ghost" className="min-h-10 px-3 text-sm" disabled={index === count - 1} onClick={() => onMove(1)} aria-label={t('playbook.scenario.down', { name })}>
          {t('playbook.down')}
        </Button>
        <Button variant="ghost" className="ml-auto min-h-10 px-3 text-sm text-danger" disabled={count === 1} onClick={onRemove}>
          {t('playbook.scenario.remove', { name })}
        </Button>
      </div>
    </fieldset>
  );
}

function Editor({ data }: { data: OrgPlaybook }) {
  const { api } = useSessionApi();
  const saved = draftOf(data.playbook);
  const [draft, setDraft] = useState<PlaybookDraft>(saved);
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [problems, setProblems] = useState<PlaybookProblem[]>([]);
  const [done, setDone] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const save = usePlaybookWrite(({ input, key: k }: { input: PlaybookDraft; key: string }) => api.playbook.update(input, { idempotencyKey: k }));
  const reset = usePlaybookWrite((k: string) => api.playbook.reset({ idempotencyKey: k }));

  const dirty = !sameDraft(draft, saved);
  const change = (next: PlaybookDraft) => {
    setDraft(next);
    setProblems([]);
    setDone(null);
    setKey(crypto.randomUUID());
  };
  const setScenario = (i: number, s: Scenario) => change({ ...draft, scenarios: draft.scenarios.map((x, j) => (j === i ? s : x)) });
  const move = (i: number, by: -1 | 1) => {
    const list = [...draft.scenarios];
    const [item] = list.splice(i, 1);
    list.splice(i + by, 0, item!);
    change({ ...draft, scenarios: list });
  };

  function onSave() {
    const { input, problems: found } = checkPlaybook(draft);
    setProblems(found);
    if (!input) return;
    save.mutate(
      { input, key },
      {
        onSuccess: (res) => {
          setDraft(draftOf(res.playbook));
          setDone(t('playbook.saved'));
          setKey(crypto.randomUUID());
        },
      },
    );
  }

  function onReset() {
    reset.mutate(crypto.randomUUID(), {
      onSuccess: (res) => {
        setDraft(draftOf(res.playbook));
        setConfirmReset(false);
        setProblems([]);
        setDone(t('playbook.resetDone'));
      },
    });
  }

  const label = data.playbook.label;
  return (
    <div className="flex flex-col gap-5 pb-28">
      <Card className="flex flex-wrap items-center gap-4 p-5">
        <div className="mr-auto">
          <p className="text-lg font-extrabold">{t('playbook.heading', { type: label })}</p>
          <p className="text-sm font-semibold text-muted">{data.playbook.tagline}</p>
        </div>
        {data.customized ? (
          <Tag tone="primary">{t('playbook.customized', { name: data.updatedByName ?? '—', time: dateTime(data.updatedAt) })}</Tag>
        ) : (
          <Tag tone="muted">{t('playbook.defaults', { type: label })}</Tag>
        )}
        {data.customized &&
          (confirmReset ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-ink">{t('playbook.resetConfirm', { type: label })}</span>
              <Button variant="soft" className="min-h-10 px-3 text-sm text-danger" disabled={reset.isPending} onClick={onReset}>
                {t('playbook.resetYes')}
              </Button>
              <Button variant="ghost" className="min-h-10 px-3 text-sm" onClick={() => setConfirmReset(false)}>
                {t('common.cancel')}
              </Button>
            </div>
          ) : (
            <Button variant="ghost" className="text-danger" onClick={() => setConfirmReset(true)}>
              {t('playbook.reset')}
            </Button>
          ))}
        {reset.isError && <ErrorState error={reset.error} className="w-full items-start p-0 text-left" />}
      </Card>
      <p className="-mt-2 text-sm font-semibold text-muted">{t('playbook.intro')}</p>

      <div className="grid gap-5 xl:grid-cols-2">
        <Section title={t('playbook.purposes')} hint={t('playbook.purposesHint')}>
          <LineList
            items={draft.purposes}
            onChange={(purposes) => change({ ...draft, purposes })}
            max={LIMITS.purposes}
            itemLabel={(n) => t('playbook.purpose.label', { n })}
            addLabel={t('playbook.purpose.add')}
          />
        </Section>
        <Section title={t('playbook.equipmentPurposes')} hint={t('playbook.equipmentPurposesHint')}>
          <LineList
            items={draft.equipmentPurposes}
            onChange={(equipmentPurposes) => change({ ...draft, equipmentPurposes })}
            max={LIMITS.purposes}
            itemLabel={(n) => t('playbook.equipmentPurpose.label', { n })}
            addLabel={t('playbook.purpose.add')}
          />
        </Section>
      </div>

      <Section title={t('playbook.rules')} hint={t('playbook.rulesHint')}>
        <div className="flex flex-col gap-2">
          {draft.rules.map((r, i) => (
            <div key={i} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] items-center gap-2">
              <input
                aria-label={t('playbook.rule.name', { n: i + 1 })}
                value={r.label}
                maxLength={40}
                placeholder={t('playbook.rule.namePlaceholder')}
                aria-invalid={r.label.trim() === '' ? true : undefined}
                onChange={(e) => change({ ...draft, rules: draft.rules.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })}
                className={INPUT}
              />
              <input
                aria-label={t('playbook.rule.value', { n: i + 1 })}
                value={r.value}
                maxLength={120}
                placeholder={t('playbook.rule.valuePlaceholder')}
                aria-invalid={r.value.trim() === '' ? true : undefined}
                onChange={(e) => change({ ...draft, rules: draft.rules.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })}
                className={INPUT}
              />
              <RemoveButton label={t('playbook.remove', { name: r.label || t('playbook.rule.name', { n: i + 1 }) })} onClick={() => change({ ...draft, rules: draft.rules.filter((_, j) => j !== i) })} />
            </div>
          ))}
          {draft.rules.length < LIMITS.rules && (
            <Button variant="ghost" className="min-h-10 self-start px-3 text-sm" onClick={() => change({ ...draft, rules: [...draft.rules, { label: '', value: '' }] })}>
              + {t('playbook.rule.add')}
            </Button>
          )}
        </div>
      </Section>

      <Section
        title={t('playbook.scenarios')}
        hint={t('playbook.scenariosHint')}
        action={
          draft.scenarios.length < LIMITS.scenarios && (
            <Button variant="soft" onClick={() => change({ ...draft, scenarios: [...draft.scenarios, newScenario()] })}>
              + {t('playbook.scenario.add')}
            </Button>
          )
        }
      >
        <div className="grid gap-4 2xl:grid-cols-2">
          {draft.scenarios.map((s, i) => (
            <ScenarioCard
              key={s.id}
              s={s}
              index={i}
              count={draft.scenarios.length}
              onChange={(next) => setScenario(i, next)}
              onMove={(by) => move(i, by)}
              onRemove={() => change({ ...draft, scenarios: draft.scenarios.filter((_, j) => j !== i) })}
            />
          ))}
        </div>
      </Section>

      <div
        className={cx(
          'fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface/95 px-6 py-3 backdrop-blur lg:left-[268px]',
          !dirty && problems.length === 0 && !done && !save.isError && 'hidden',
        )}
      >
        <div className="flex flex-wrap items-center gap-3">
          <div className="mr-auto min-w-0">
            {problems.length > 0 ? (
              <ul role="alert" className="text-sm font-bold text-danger">
                {problems.slice(0, 3).map((p, i) => (
                  <li key={i}>{t(p.key, p.params)}</li>
                ))}
                {problems.length > 3 && <li>{t('playbook.err.more', { n: problems.length - 3 })}</li>}
              </ul>
            ) : save.isError ? (
              <ErrorState error={save.error} className="items-start p-0 text-left" />
            ) : done && !dirty ? (
              <p role="status" className="text-sm font-semibold text-success">
                {done}
              </p>
            ) : (
              <p className="text-sm font-bold text-ink">{t('playbook.unsaved')}</p>
            )}
          </div>
          {dirty && (
            <>
              <Button variant="ghost" onClick={() => change(saved)}>
                {t('playbook.discard')}
              </Button>
              <Button onClick={onSave} disabled={save.isPending}>
                {save.isPending ? t('playbook.saving') : t('playbook.save')}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function PlaybookEditor() {
  const pb = usePlaybook();
  const org = useOrg();
  if (pb.isPending) return <Loading />;
  if (pb.isError && !pb.data) return <ErrorState error={pb.error} onRetry={() => void pb.refetch()} />;
  // A new organization, or a new type after a settings change, starts the editor again; a save or a
  // reset updates the draft itself, so its message stays.
  return <Editor key={`${org}:${pb.data.playbook.type}`} data={pb.data} />;
}
