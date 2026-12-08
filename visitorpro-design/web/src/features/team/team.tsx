'use client';

import { useState, type FormEvent } from 'react';

import { isApiError } from '@/api/errors';
import type { Member, MemberLookup } from '@/api/schema';
import { roles, type Role } from '@/lib/permissions';

import { Field, SelectField } from '~/components/field';
import { useSession } from '~/components/providers';
import { Avatar, Button, Card, Empty, ErrorState, Loading, Tag } from '~/components/ui';
import { t } from '~/i18n';
import { dateTime } from '~/lib/format';

import { useAddMember, useDecideJoin, useJoinRequests, useLookup, useMembers, useRemoveMember, useUpdateMember } from './queries';

const SMALL_SELECT = 'min-h-10 rounded-[12px] border border-border-strong bg-surface px-2.5 text-sm font-semibold text-ink disabled:opacity-60';

function useActiveOrg() {
  return useSession((s) => s.orgs.find((o) => o.id === s.orgId));
}

function AddMember() {
  const org = useActiveOrg();
  const lookup = useLookup();
  const add = useAddMember();
  const [username, setUsername] = useState('');
  const [found, setFound] = useState<MemberLookup | null>(null);
  const [role, setRole] = useState<Role>('staff');
  const [siteId, setSiteId] = useState('');
  const [added, setAdded] = useState<string | null>(null);

  function onFind(e: FormEvent) {
    e.preventDefault();
    const name = username.trim().replace(/^@/, '');
    if (!name) return;
    setFound(null);
    setAdded(null);
    lookup.mutate(name, { onSuccess: setFound });
  }

  function onAdd() {
    if (!found) return;
    add.mutate(
      { username: found.username, role, siteId: siteId || null },
      {
        onSuccess: (m) => {
          setAdded(t('team.added', { name: m.name, role: t(`role.${m.role}`) }));
          setFound(null);
          setUsername('');
        },
      },
    );
  }

  const notFound = lookup.isError && isApiError(lookup.error) && lookup.error.code === 'not_found';
  return (
    <Card className="p-6">
      <h2 className="text-lg font-extrabold">{t('team.add.title')}</h2>
      <p className="mb-5 text-sm font-semibold text-muted">{t('team.add.subtitle')}</p>
      <form onSubmit={onFind} noValidate className="flex flex-wrap items-end gap-3">
        <div className="min-w-[240px] flex-1 [&>div]:mb-0">
          <Field
            label={t('team.username')}
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              setFound(null);
              lookup.reset();
            }}
            autoComplete="off"
            maxLength={40}
            error={notFound ? t('team.notFound') : null}
          />
        </div>
        <Button type="submit" variant="soft" disabled={lookup.isPending || !username.trim()}>
          {lookup.isPending ? t('team.finding') : t('team.find')}
        </Button>
      </form>
      {lookup.isError && !notFound && <ErrorState error={lookup.error} className="p-2" />}
      {found &&
        (found.member ? (
          <p role="status" className="mt-4 text-sm font-bold text-warning">
            {t('team.alreadyMember', { name: found.name })}
          </p>
        ) : (
          <div className="mt-5 rounded-[18px] border border-border p-4">
            <p role="status" className="mb-4 flex items-center gap-3 text-sm font-bold text-ink">
              <Avatar name={found.name} />
              {t('team.found', { name: found.name, username: found.username })}
            </p>
            <div className="grid gap-x-4 sm:grid-cols-2">
              <SelectField label={t('team.role')} value={role} onChange={(e) => setRole(e.target.value as Role)}>
                {roles.map((r) => (
                  <option key={r} value={r}>
                    {t(`role.${r}`)}
                  </option>
                ))}
              </SelectField>
              <SelectField label={t('team.site')} value={siteId} onChange={(e) => setSiteId(e.target.value)}>
                <option value="">{t('team.anySite')}</option>
                {(org?.sites ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </SelectField>
            </div>
            {add.isError && <ErrorState error={add.error} className="mb-3 p-2" />}
            <Button onClick={onAdd} disabled={add.isPending}>
              {add.isPending ? t('team.adding') : t('team.add')}
            </Button>
          </div>
        ))}
      {added && (
        <p role="status" className="mt-4 rounded-[14px] bg-success-soft px-4 py-3 text-sm font-semibold text-success">
          {added}
        </p>
      )}
      {org?.code && <p className="mt-4 text-xs font-semibold text-muted">{t('team.code', { code: org.code })}</p>}
    </Card>
  );
}

function MemberRow({ m, me }: { m: Member; me: boolean }) {
  const org = useActiveOrg();
  const update = useUpdateMember();
  const remove = useRemoveMember();
  const [confirming, setConfirming] = useState(false);
  const busy = update.isPending || remove.isPending;
  const error = update.error ?? remove.error;

  return (
    <tr className="border-t border-surface-tint align-middle font-semibold">
      <td className="px-5 py-3">
        <div className="flex items-center gap-3">
          <Avatar name={m.name} />
          <div className="min-w-0">
            <p className="truncate font-bold text-ink">
              {m.name}
              {me && <span className="ml-2 text-xs font-bold text-muted">({t('common.you')})</span>}
            </p>
            <p className="truncate text-xs text-muted">@{m.username}</p>
          </div>
        </div>
      </td>
      <td className="px-3 py-3">
        <select
          aria-label={t('team.roleFor', { name: m.name })}
          value={m.role}
          disabled={me || busy}
          onChange={(e) => update.mutate({ userId: m.userId, input: { role: e.target.value as Role } })}
          className={SMALL_SELECT}
        >
          {roles.map((r) => (
            <option key={r} value={r}>
              {t(`role.${r}`)}
            </option>
          ))}
        </select>
      </td>
      <td className="px-3 py-3">
        <select
          aria-label={t('team.siteFor', { name: m.name })}
          value={m.siteId ?? ''}
          disabled={busy}
          onChange={(e) => update.mutate({ userId: m.userId, input: { siteId: e.target.value || null } })}
          className={SMALL_SELECT}
        >
          <option value="">{t('team.anySite')}</option>
          {(org?.sites ?? []).map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </td>
      <td className="px-3 py-3">{m.active ? <Tag tone="success">{t('team.active')}</Tag> : <Tag tone="muted">{t('team.disabled')}</Tag>}</td>
      <td className="px-5 py-3">
        {me ? (
          <p className="text-xs font-semibold text-muted">{t('team.selfNote')}</p>
        ) : confirming ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-ink">{t('team.removeConfirm', { name: m.name })}</span>
            <Button variant="soft" className="min-h-10 px-3 text-sm text-danger" disabled={busy} onClick={() => remove.mutate(m.userId, { onSettled: () => setConfirming(false) })}>
              {t('team.removeYes')}
            </Button>
            <Button variant="ghost" className="min-h-10 px-3 text-sm" onClick={() => setConfirming(false)}>
              {t('common.cancel')}
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" className="min-h-10 px-3 text-sm" disabled={busy} onClick={() => update.mutate({ userId: m.userId, input: { active: !m.active } })}>
              {m.active ? t('team.disable') : t('team.enable')}
            </Button>
            <Button variant="ghost" className="min-h-10 px-3 text-sm text-danger" disabled={busy} onClick={() => setConfirming(true)}>
              {t('team.remove')}
            </Button>
          </div>
        )}
        {error && <ErrorState error={error} className="items-start p-0 pt-2 text-left" />}
      </td>
    </tr>
  );
}

function Members() {
  const members = useMembers();
  const me = useSession((s) => s.user?.id);
  const items = members.data?.items ?? [];
  return (
    <Card className="overflow-hidden">
      <h2 className="p-5 pb-3 text-lg font-extrabold">{t('team.members')}</h2>
      {members.isPending ? (
        <Loading />
      ) : members.isError && !members.data ? (
        <ErrorState error={members.error} onRetry={() => void members.refetch()} />
      ) : items.length === 0 ? (
        <Empty>{t('team.empty')}</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse text-left text-sm">
            <thead className="bg-[#F7F9FE] text-xs font-extrabold uppercase tracking-[.6px] text-muted">
              <tr>
                <th scope="col" className="px-5 py-3">{t('team.col.member')}</th>
                <th scope="col" className="px-3 py-3">{t('team.col.role')}</th>
                <th scope="col" className="px-3 py-3">{t('team.col.site')}</th>
                <th scope="col" className="px-3 py-3">{t('team.col.access')}</th>
                <th scope="col" className="px-5 py-3">{t('team.col.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((m) => (
                <MemberRow key={m.userId} m={m} me={m.userId === me} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function JoinRequests() {
  const requests = useJoinRequests();
  const decide = useDecideJoin();
  const [roleFor, setRoleFor] = useState<Record<string, Role>>({});
  const items = requests.data?.items ?? [];
  return (
    <Card className="overflow-hidden">
      <h2 className="p-5 pb-3 text-lg font-extrabold">{t('team.requests')}</h2>
      {requests.isPending ? (
        <Loading />
      ) : requests.isError && !requests.data ? (
        <ErrorState error={requests.error} onRetry={() => void requests.refetch()} />
      ) : items.length === 0 ? (
        <Empty>{t('team.requestsEmpty')}</Empty>
      ) : (
        <ul>
          {items.map((r) => (
            <li key={r.id} className="flex flex-col gap-3 border-t border-surface-tint px-5 py-3 text-sm">
              <div className="flex items-center gap-3">
                <Avatar name={r.name} />
                <div className="min-w-0">
                  <p className="truncate font-bold text-ink">{r.name}</p>
                  <p className="text-xs font-semibold text-muted">
                    @{r.username} · {t('team.requested', { time: dateTime(r.createdAt) })}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label={t('team.requestRole', { name: r.name })}
                  value={roleFor[r.id] ?? 'staff'}
                  onChange={(e) => setRoleFor((x) => ({ ...x, [r.id]: e.target.value as Role }))}
                  className={SMALL_SELECT}
                >
                  {roles.map((x) => (
                    <option key={x} value={x}>
                      {t(`role.${x}`)}
                    </option>
                  ))}
                </select>
                <Button className="min-h-10 px-4 text-sm" disabled={decide.isPending} onClick={() => decide.mutate({ id: r.id, input: { decision: 'approve', role: roleFor[r.id] ?? 'staff' } })}>
                  {t('team.approve')}
                </Button>
                <Button variant="ghost" className="min-h-10 px-4 text-sm" disabled={decide.isPending} onClick={() => decide.mutate({ id: r.id, input: { decision: 'decline' } })}>
                  {t('team.decline')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {decide.isError && <ErrorState error={decide.error} className="p-3" />}
    </Card>
  );
}

export function Team() {
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex min-w-0 flex-col gap-5">
        <AddMember />
        <Members />
      </div>
      <JoinRequests />
    </div>
  );
}
