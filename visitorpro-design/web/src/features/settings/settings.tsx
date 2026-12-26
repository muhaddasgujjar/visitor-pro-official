'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';

import type { OrgSize, PhotoPolicy, RetentionDays, Settings, UpdateOrgInput } from '@/api/schema';
import { getPlaybook, orgTypes, type OrgType } from '@/features/playbooks';

import { Field, SelectField } from '~/components/field';
import { useSession, useSessionApi } from '~/components/providers';
import { Button, Card, ErrorState, Loading, Switch } from '~/components/ui';
import { t, type TranslationKey } from '~/i18n';

const SIZES: readonly OrgSize[] = ['1-10', '11-50', '51-200', '200+'];
const RETENTION: readonly RetentionDays[] = [30, 90, 180, 365];
const PHOTO: readonly PhotoPolicy[] = ['off', 'optional', 'required'];
const SWITCHES = ['requireIdScan', 'requirePhoto', 'hostApproval', 'consent', 'overstayAlerts', 'watchlistScreening'] as const;
type SwitchKey = (typeof SWITCHES)[number];

/** The settings as the form holds them: capacity as typed. */
export type SettingsDraft = Omit<Settings, 'capacity'> & { capacity: string };

export function settingsDraft(s: Settings): SettingsDraft {
  return { ...s, capacity: s.capacity === null ? '' : String(s.capacity) };
}

/** Only what changed, or the reason it cannot be saved. */
export function settingsChanges(saved: Settings, d: SettingsDraft): { changes: Partial<Settings> | null; problem: TranslationKey | null } {
  const raw = d.capacity.trim();
  const capacity = raw === '' ? null : Number(raw);
  if (capacity !== null && (!Number.isInteger(capacity) || capacity < 1 || capacity > 100_000)) return { changes: null, problem: 'settings.err.capacity' };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(d.endOfDay)) return { changes: null, problem: 'settings.err.endOfDay' };
  const next: Settings = { ...d, capacity };
  const changes = Object.fromEntries(Object.entries(next).filter(([k, v]) => saved[k as keyof Settings] !== v)) as Partial<Settings>;
  return { changes, problem: null };
}

function useOrg() {
  return useSession((s) => s.orgId) ?? '';
}

function Organization() {
  const session = useSessionApi();
  const org = useSession((s) => s.orgs.find((o) => o.id === s.orgId));
  const qc = useQueryClient();
  const [name, setName] = useState(org?.name ?? '');
  const [type, setType] = useState<OrgType>(org?.type ?? 'office');
  const [size, setSize] = useState<OrgSize>(org?.size ?? '1-10');
  const [done, setDone] = useState(false);
  const save = useMutation({
    mutationFn: (input: UpdateOrgInput) => session.api.orgs.update(org!.id, input),
    onSuccess: async () => {
      // The header, the switcher and the playbook follow the new name and type.
      await session.reloadAccount();
      void qc.invalidateQueries({ queryKey: [org!.id, 'playbook'] });
      setDone(true);
    },
  });
  if (!org) return null;

  const input: UpdateOrgInput = {
    ...(name.trim() !== org.name ? { name: name.trim() } : {}),
    ...(type !== org.type ? { type } : {}),
    ...(size !== org.size ? { size } : {}),
  };
  const dirty = Object.keys(input).length > 0;
  const nameError = name.trim() === '' ? t('settings.err.name') : null;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (nameError || !dirty) return;
    save.mutate(input);
  }

  return (
    <Card className="p-6">
      <h2 className="text-[17px] font-extrabold">{t('settings.org.title')}</h2>
      <p className="mb-5 text-sm font-semibold text-muted">{t('settings.org.subtitle', { code: org.code })}</p>
      <form onSubmit={onSubmit} noValidate>
        <Field label={t('settings.org.name')} value={name} maxLength={120} error={nameError} onChange={(e) => (setName(e.target.value), setDone(false))} />
        <SelectField
          label={t('settings.org.type')}
          value={type}
          hint={type !== org.type ? t('settings.org.typeHint', { type: getPlaybook(type).label }) : undefined}
          onChange={(e) => (setType(e.target.value as OrgType), setDone(false))}
        >
          {orgTypes.map((x) => (
            <option key={x} value={x}>
              {getPlaybook(x).label}
            </option>
          ))}
        </SelectField>
        <SelectField label={t('settings.org.size')} value={size} onChange={(e) => (setSize(e.target.value as OrgSize), setDone(false))}>
          {SIZES.map((x) => (
            <option key={x} value={x}>
              {t('settings.org.sizeValue', { size: x })}
            </option>
          ))}
        </SelectField>
        {save.isError && <ErrorState error={save.error} className="mb-3 items-start p-0 text-left" />}
        {done && !dirty && (
          <p role="status" className="mb-3 text-sm font-semibold text-success">
            {t('settings.saved')}
          </p>
        )}
        <Button type="submit" disabled={!dirty || !!nameError || save.isPending}>
          {save.isPending ? t('settings.saving') : t('settings.org.save')}
        </Button>
      </form>
    </Card>
  );
}

function Policies({ saved }: { saved: Settings }) {
  const { api } = useSessionApi();
  const org = useOrg();
  const qc = useQueryClient();
  const [draft, setDraft] = useState<SettingsDraft>(() => settingsDraft(saved));
  const [problem, setProblem] = useState<TranslationKey | null>(null);
  const [done, setDone] = useState(false);
  const [key, setKey] = useState(() => crypto.randomUUID());
  const save = useMutation({
    mutationFn: ({ changes, key: k }: { changes: Partial<Settings>; key: string }) => api.settings.update(changes, { idempotencyKey: k }),
    onSuccess: (next) => {
      qc.setQueryData([org, 'settings'], next);
      setDraft(settingsDraft(next));
      setDone(true);
      setKey(crypto.randomUUID());
    },
  });
  const set = <K extends keyof SettingsDraft>(k: K, v: SettingsDraft[K]) => {
    setDraft({ ...draft, [k]: v });
    setProblem(null);
    setDone(false);
    setKey(crypto.randomUUID());
  };
  const { changes } = settingsChanges(saved, draft);
  const dirty = JSON.stringify(settingsDraft(saved)) !== JSON.stringify(draft);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const { changes: c, problem: p } = settingsChanges(saved, draft);
    setProblem(p);
    if (!c || Object.keys(c).length === 0) return;
    save.mutate({ changes: c, key });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      <Card className="p-6">
        <h2 className="text-[17px] font-extrabold">{t('settings.policies.title')}</h2>
        <p className="mb-4 text-sm font-semibold text-muted">{t('settings.policies.subtitle')}</p>
        <ul className="flex flex-col">
          {SWITCHES.map((k: SwitchKey) => (
            <li key={k} className="flex items-center gap-4 border-t border-surface-tint py-3 first:border-t-0">
              <div className="mr-auto">
                <p className="font-bold text-ink">{t(`settings.switch.${k}`)}</p>
                <p className="text-xs font-semibold text-muted">{t(`settings.switch.${k}.hint`)}</p>
              </div>
              <Switch on={draft[k]} label={t(`settings.switch.${k}`)} onChange={(on) => set(k, on)} />
            </li>
          ))}
        </ul>
      </Card>

      <Card className="p-6">
        <h2 className="text-[17px] font-extrabold">{t('settings.data.title')}</h2>
        <p className="mb-5 text-sm font-semibold text-muted">{t('settings.data.subtitle')}</p>
        <div className="grid gap-x-5 md:grid-cols-2">
          <SelectField
            label={t('settings.retention')}
            hint={t('settings.retentionHint')}
            value={draft.retentionDays}
            onChange={(e) => set('retentionDays', Number(e.target.value) as RetentionDays)}
          >
            {RETENTION.map((d) => (
              <option key={d} value={d}>
                {t('settings.retentionValue', { n: d })}
              </option>
            ))}
          </SelectField>
          <SelectField label={t('settings.photoPolicy')} hint={t('settings.photoPolicyHint')} value={draft.photoPolicy} onChange={(e) => set('photoPolicy', e.target.value as PhotoPolicy)}>
            {PHOTO.map((p) => (
              <option key={p} value={p}>
                {t(`settings.photo.${p}`)}
              </option>
            ))}
          </SelectField>
          <Field
            label={t('settings.capacity')}
            hint={t('settings.capacityHint')}
            inputMode="numeric"
            value={draft.capacity}
            onChange={(e) => set('capacity', e.target.value.replace(/[^\d]/g, ''))}
            error={problem === 'settings.err.capacity' ? t(problem) : null}
            maxLength={6}
          />
          <Field
            label={t('settings.endOfDay')}
            hint={t('settings.endOfDayHint')}
            type="time"
            value={draft.endOfDay}
            onChange={(e) => set('endOfDay', e.target.value)}
            error={problem === 'settings.err.endOfDay' ? t(problem) : null}
          />
        </div>
        {save.isError && <ErrorState error={save.error} className="mb-3 items-start p-0 text-left" />}
        {done && !dirty && (
          <p role="status" className="mb-3 text-sm font-semibold text-success">
            {t('settings.saved')}
          </p>
        )}
        <div className="flex gap-2">
          <Button type="submit" disabled={!dirty || save.isPending || (changes !== null && Object.keys(changes).length === 0)}>
            {save.isPending ? t('settings.saving') : t('settings.save')}
          </Button>
          {dirty && (
            <Button variant="ghost" onClick={() => (setDraft(settingsDraft(saved)), setProblem(null))}>
              {t('playbook.discard')}
            </Button>
          )}
        </div>
      </Card>
    </form>
  );
}

export function SettingsPage() {
  const { api } = useSessionApi();
  const org = useOrg();
  const settings = useQuery({ queryKey: [org, 'settings'], queryFn: () => api.settings.get(), enabled: !!org });
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[400px_minmax(0,1fr)]">
      <div>
        <Organization key={org} />
      </div>
      <div>
        {settings.isPending ? (
          <Loading />
        ) : settings.isError && !settings.data ? (
          <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />
        ) : (
          <Policies key={org} saved={settings.data} />
        )}
      </div>
    </div>
  );
}
