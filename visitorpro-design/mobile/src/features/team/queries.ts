import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '@/api';
import { isApiError } from '@/api/errors';
import type { AddMemberInput, JoinDecisionInput, Member, Page, UpdateMemberInput } from '@/api/schema';
import { orgKey } from '@/lib/queryClient';
import { useSessionStore } from '@/store/session';

const useOrgId = () => useSessionStore((s) => s.orgId);
export const membersKey = (orgId: string | null) => orgKey(orgId, 'members');
export const joinRequestsKey = (orgId: string | null) => orgKey(orgId, 'join-requests');

/** The team of the active organization (admin only; one page covers a pilot team). */
export function useMembers(allowed: boolean) {
  const orgId = useOrgId();
  return useQuery({ queryKey: membersKey(orgId), enabled: !!orgId && allowed, queryFn: () => api.members.list({ limit: 200 }) });
}

export type LookupState = { status: 'idle' } | { status: 'searching' } | { status: 'none' } | { status: 'found'; username: string; name: string; member: boolean } | { status: 'error'; error: unknown };

/** Looks a username up as it is typed (the canvas add sheet): found, already a member, or no such account. */
export function useMemberLookup(username: string | null): LookupState {
  const orgId = useOrgId();
  const q = useQuery({
    queryKey: [...membersKey(orgId), 'lookup', username],
    enabled: !!orgId && !!username,
    queryFn: () => api.members.lookup(username!),
    retry: false,
    staleTime: 0,
  });
  if (!username) return { status: 'idle' };
  if (q.isPending) return { status: 'searching' };
  if (q.error) return isApiError(q.error) && q.error.code === 'not_found' ? { status: 'none' } : { status: 'error', error: q.error };
  return { status: 'found', ...q.data };
}

function useSetMembers() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return {
    set: (fn: (items: Member[]) => Member[]) => client.setQueryData<Page<Member>>(membersKey(orgId), (p) => (p ? { ...p, items: fn(p.items) } : p)),
    refresh: () => void client.invalidateQueries({ queryKey: membersKey(orgId) }),
  };
}

/** Admin changes need a connection (PRD section 11 offline table); the server audits each one. */
export function useAddMember() {
  const members = useSetMembers();
  return useMutation({
    mutationFn: (input: AddMemberInput) => api.members.add(input),
    onSuccess: (m) => {
      members.set((items) => [...items, m]);
      members.refresh();
    },
  });
}

export function useUpdateMember() {
  const members = useSetMembers();
  return useMutation({
    mutationFn: ({ userId, patch }: { userId: string; patch: UpdateMemberInput }) => api.members.update(userId, patch),
    onSuccess: (m) => {
      members.set((items) => items.map((x) => (x.userId === m.userId ? m : x)));
      members.refresh();
    },
  });
}

export function useRemoveMember() {
  const members = useSetMembers();
  return useMutation({
    mutationFn: (userId: string) => api.members.remove(userId),
    onSuccess: (_r, userId) => {
      members.set((items) => items.filter((x) => x.userId !== userId));
      members.refresh();
    },
  });
}

export function useJoinRequests(allowed: boolean) {
  const orgId = useOrgId();
  return useQuery({ queryKey: joinRequestsKey(orgId), enabled: !!orgId && allowed, queryFn: () => api.members.joinRequests() });
}

/** Approving adds the person to the team, so the member list is refreshed as well. */
export function useDecideJoin() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, input }: { requestId: string; input: JoinDecisionInput }) => api.members.decideJoin(requestId, input),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: joinRequestsKey(orgId) });
      void client.invalidateQueries({ queryKey: membersKey(orgId) });
    },
  });
}
