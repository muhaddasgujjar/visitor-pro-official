'use client';

import { useState, type FormEvent } from 'react';

import type { InviteChannel, InviteResponse } from '@/api/schema';

import { Field, SelectField } from '~/components/field';
import { useSession } from '~/components/providers';
import { Button, Card, ErrorState } from '~/components/ui';
import { t } from '~/i18n';

import { CHANNELS, checkInvite, type InviteDraft, type InviteProblem } from './invite-rules';
import { useHosts, useSendInvite } from './queries';
import { ShareLink } from './share-link';

/** A datetime-local value for the next half hour. */
function nextSlot(now = new Date()): string {
  const d = new Date(now);
  d.setSeconds(0, 0);
  d.setMinutes(d.getMinutes() < 30 ? 30 : 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const blank = (hostId: string): InviteDraft => ({ name: '', phone: '', email: '', company: '', purpose: '', when: nextSlot(), hostId, channel: 'whatsapp' });

export function useDefaultHost(): string {
  const me = useSession((s) => s.user?.id);
  const hosts = useHosts();
  return hosts.data?.some((h) => h.id === me) ? me! : '';
}

export function InviteForm() {
  const hosts = useHosts();
  const defaultHost = useDefaultHost();
  const send = useSendInvite();
  const [draft, setDraft] = useState<InviteDraft | null>(null);
  const [problems, setProblems] = useState<InviteProblem[]>([]);
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [sent, setSent] = useState<{ r: InviteResponse; asked: InviteChannel } | null>(null);

  // The host list loads after the first render; until the user picks one, follow the default.
  const d = draft ?? blank(defaultHost);
  const set = (field: keyof InviteDraft) => (value: string) => {
    setDraft({ ...d, [field]: value });
    setProblems((p) => p.filter((x) => x.field !== field));
    setSent(null);
    // A changed invite is a new write.
    setKey(crypto.randomUUID());
  };
  const errorFor = (field: keyof InviteDraft) => {
    const p = problems.find((x) => x.field === field);
    return p ? t(p.message, p.params) : null;
  };

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const { input, problems: found } = checkInvite(d);
    setProblems(found);
    if (!input) return;
    send.mutate(
      { input, key },
      {
        onSuccess: (r) => {
          setSent({ r, asked: input.channel });
          setDraft(blank(d.hostId));
          setKey(crypto.randomUUID());
        },
      },
    );
  }

  return (
    <Card className="p-6">
      <h2 className="text-[17px] font-extrabold">{t('invites.one.title')}</h2>
      <p className="mb-5 text-sm font-semibold text-muted">{t('invites.one.subtitle')}</p>
      <form onSubmit={onSubmit} noValidate>
        <div className="grid gap-x-4 sm:grid-cols-2">
          <Field label={t('invites.name')} value={d.name} onChange={(e) => set('name')(e.target.value)} error={errorFor('name')} maxLength={120} autoComplete="off" />
          <Field label={t('invites.phone')} value={d.phone} onChange={(e) => set('phone')(e.target.value)} error={errorFor('phone')} hint={t('invites.phoneHint')} inputMode="tel" autoComplete="off" />
          <Field label={t('invites.email')} type="email" value={d.email} onChange={(e) => set('email')(e.target.value)} error={errorFor('email')} autoComplete="off" />
          <Field label={t('invites.company')} value={d.company} onChange={(e) => set('company')(e.target.value)} maxLength={120} autoComplete="off" />
          <Field label={t('invites.purpose')} value={d.purpose} onChange={(e) => set('purpose')(e.target.value)} error={errorFor('purpose')} maxLength={200} />
          <Field label={t('invites.when')} type="datetime-local" value={d.when} onChange={(e) => set('when')(e.target.value)} error={errorFor('when')} />
          <SelectField label={t('invites.host')} value={d.hostId} onChange={(e) => set('hostId')(e.target.value)} error={errorFor('hostId')} disabled={hosts.isPending}>
            <option value="">—</option>
            {(hosts.data ?? []).map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </SelectField>
          <SelectField label={t('invites.channel')} value={d.channel} onChange={(e) => set('channel')(e.target.value)} error={errorFor('channel')}>
            {CHANNELS.map((c) => (
              <option key={c} value={c}>
                {t(`invites.channel.${c}`)}
              </option>
            ))}
          </SelectField>
        </div>
        {send.isError && <ErrorState error={send.error} className="mb-3 p-2" />}
        {sent && <SentNote sent={sent.r} asked={sent.asked} />}
        <Button type="submit" disabled={send.isPending}>
          {send.isPending ? t('invites.sending') : t('invites.send')}
        </Button>
      </form>
    </Card>
  );
}

function SentNote({ sent, asked }: { sent: InviteResponse; asked: InviteChannel }) {
  const channel = t(`invites.channel.${sent.deliveredVia}`);
  return (
    <div role="status" className="mb-3 rounded-control bg-success-soft px-4 py-3 text-sm font-semibold text-success">
      {sent.share ? (
        <>
          <p>{t('invites.ready', { name: sent.visit.visitor.name, pass: sent.pass.number, channel })}</p>
          <ShareLink share={sent.share} />
        </>
      ) : (
        <>
          <p>{t('invites.sent', { name: sent.visit.visitor.name, pass: sent.pass.number, channel })}</p>
          {sent.deliveredVia !== asked && <p className="mt-1 text-warning">{t('invites.fellBack', { channel })}</p>}
        </>
      )}
    </div>
  );
}
