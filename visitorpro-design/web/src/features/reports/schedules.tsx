'use client';

import { useState, type FormEvent } from 'react';

import type { Member, ReportSchedule } from '@/api/schema';

import { useSession } from '~/components/providers';
import { Button, Card, cx, Empty, ErrorState, Loading, Tag } from '~/components/ui';
import { t } from '~/i18n';
import { dateTime } from '~/lib/format';

import { useMembers } from '../team/queries';
import { useSaveSchedule, useSchedules } from './queries';

type Draft = { enabled: boolean; recipients: string[] };

/** What a save would send, or the reason it cannot. */
export function checkSchedule(d: Draft): { problem: 'reports.schedule.needOne' | null } {
  return { problem: d.enabled && d.recipients.length === 0 ? 'reports.schedule.needOne' : null };
}

function Switch({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cx('relative h-7 w-12 flex-none rounded-full transition', on ? 'bg-primary' : 'bg-border-strong')}
    >
      <span className={cx('absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all', on ? 'left-6' : 'left-1')} aria-hidden />
    </button>
  );
}

function ScheduleRow({ schedule, admins, meId }: { schedule: ReportSchedule; admins: Member[]; meId: string | undefined }) {
  const save = useSaveSchedule();
  const [draft, setDraft] = useState<Draft>({ enabled: schedule.enabled, recipients: schedule.recipients });
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const dirty = draft.enabled !== schedule.enabled || [...draft.recipients].sort().join() !== [...schedule.recipients].sort().join();
  const change = (d: Draft) => {
    setDraft(d);
    setProblem(null);
    setSaved(false);
    setKey(crypto.randomUUID());
  };
  const onToggle = (on: boolean) => {
    // Turning it on with nobody picked starts with the admin doing it.
    const recipients = on && draft.recipients.length === 0 && meId && admins.some((a) => a.userId === meId) ? [meId] : draft.recipients;
    change({ enabled: on, recipients });
  };
  const onPick = (userId: string, picked: boolean) =>
    change({ ...draft, recipients: picked ? [...draft.recipients, userId] : draft.recipients.filter((x) => x !== userId) });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const { problem: p } = checkSchedule(draft);
    if (p) {
      setProblem(t(p));
      return;
    }
    save.mutate({ range: schedule.range, input: draft, key }, { onSuccess: () => setSaved(true) });
  }

  const title = t(`reports.schedule.${schedule.range}`);
  // Former admins stay listed while picked, so saving never drops someone silently.
  const people = [...admins, ...draft.recipients.filter((id) => !admins.some((a) => a.userId === id)).map((userId) => ({ userId, name: t('reports.schedule.formerAdmin'), username: '' }) as Member)];
  return (
    <form onSubmit={onSubmit} className="border-t border-surface-tint px-5 py-4 first:border-t-0" aria-label={title}>
      <div className="flex flex-wrap items-center gap-3">
        <Switch on={draft.enabled} label={t('reports.schedule.toggle', { name: title })} onChange={onToggle} />
        <div className="mr-auto">
          <p className="font-bold text-ink">{title}</p>
          <p className="text-xs font-semibold text-muted">{t(`reports.schedule.${schedule.range}.when`)}</p>
        </div>
        {schedule.enabled ? <Tag tone="success">{t('reports.schedule.on')}</Tag> : <Tag tone="muted">{t('reports.schedule.off')}</Tag>}
      </div>
      {schedule.enabled && (
        <p className="mt-2 text-xs font-semibold text-muted">
          {t('reports.schedule.next', { time: dateTime(schedule.nextRunAt) })}
          {schedule.lastSentAt ? ` · ${t('reports.schedule.last', { time: dateTime(schedule.lastSentAt) })}` : ''}
        </p>
      )}
      {draft.enabled && (
        <fieldset className="mt-3">
          <legend className="mb-2 text-xs font-bold text-muted">{t('reports.schedule.to')}</legend>
          <div className="flex flex-wrap gap-2">
            {people.map((a) => {
              const picked = draft.recipients.includes(a.userId);
              return (
                <label
                  key={a.userId}
                  className={cx('flex min-h-10 cursor-pointer items-center gap-2 rounded-chip border px-3 text-sm font-bold', picked ? 'border-primary bg-primary-soft text-primary-dark' : 'border-border text-ink-soft')}
                >
                  <input type="checkbox" checked={picked} onChange={(e) => onPick(a.userId, e.target.checked)} className="h-4 w-4 accent-[#2456E8]" />
                  {a.name}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}
      {problem && (
        <p role="alert" className="mt-2 text-sm font-bold text-danger">
          {problem}
        </p>
      )}
      {save.isError && <ErrorState error={save.error} className="items-start p-0 pt-2 text-left" />}
      {saved && !dirty && (
        <p role="status" className="mt-2 text-sm font-semibold text-success">
          {t('reports.schedule.saved')}
        </p>
      )}
      {dirty && (
        <div className="mt-3 flex gap-2">
          <Button type="submit" disabled={save.isPending} className="min-h-10 px-4 text-sm">
            {save.isPending ? t('reports.schedule.saving') : t('reports.schedule.save')}
          </Button>
          <Button variant="ghost" className="min-h-10 px-4 text-sm" onClick={() => change({ enabled: schedule.enabled, recipients: schedule.recipients })}>
            {t('common.cancel')}
          </Button>
        </div>
      )}
    </form>
  );
}

export function Schedules() {
  const schedules = useSchedules();
  const members = useMembers();
  const meId = useSession((s) => s.user?.id);
  const orgId = useSession((s) => s.orgId);
  const admins = (members.data?.items ?? []).filter((m) => m.role === 'admin' && m.active);
  return (
    <Card className="overflow-hidden">
      <div className="p-5 pb-3">
        <h2 className="text-lg font-extrabold">{t('reports.schedule.title')}</h2>
        <p className="text-sm font-semibold text-muted">{t('reports.schedule.subtitle')}</p>
      </div>
      {schedules.isPending || members.isPending ? (
        <Loading />
      ) : schedules.isError && !schedules.data ? (
        <ErrorState error={schedules.error} onRetry={() => void schedules.refetch()} />
      ) : members.isError && !members.data ? (
        <ErrorState error={members.error} onRetry={() => void members.refetch()} />
      ) : admins.length === 0 ? (
        <Empty>{t('reports.schedule.noAdmins')}</Empty>
      ) : (
        // A draft belongs to one organization: switching starts every row again.
        schedules.data.map((s) => <ScheduleRow key={`${orgId}:${s.range}`} schedule={s} admins={admins} meId={meId} />)
      )}
    </Card>
  );
}
