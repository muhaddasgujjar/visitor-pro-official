'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { AddMemberInput, JoinDecisionInput, UpdateMemberInput } from '@/api/schema';

import { useSession, useSessionApi } from '~/components/providers';

function useOrg() {
  return useSession((s) => s.orgId) ?? '';
}

/** Teams are small: the first 100 members (the API's largest page). */
export function useMembers() {
  const { api } = useSessionApi();
  const org = useOrg();
  return useQuery({ queryKey: [org, 'members'], queryFn: () => api.members.list({ limit: 100 }), enabled: !!org });
}

export function useJoinRequests() {
  const { api } = useSessionApi();
  const org = useOrg();
  return useQuery({ queryKey: [org, 'join-requests'], queryFn: () => api.members.joinRequests(), enabled: !!org });
}

export function useLookup() {
  const { api } = useSessionApi();
  return useMutation({ mutationFn: (username: string) => api.members.lookup(username) });
}

function useMemberMutation<V, R>(fn: (v: V) => Promise<R>) {
  const org = useOrg();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: [org, 'members'] });
      void qc.invalidateQueries({ queryKey: [org, 'join-requests'] });
      // Hosts lists (invites) come from the team.
      void qc.invalidateQueries({ queryKey: [org, 'hosts'] });
    },
  });
}

export function useAddMember() {
  const { api } = useSessionApi();
  return useMemberMutation((input: AddMemberInput) => api.members.add(input));
}

export function useUpdateMember() {
  const { api } = useSessionApi();
  return useMemberMutation(({ userId, input }: { userId: string; input: UpdateMemberInput }) => api.members.update(userId, input));
}

export function useRemoveMember() {
  const { api } = useSessionApi();
  return useMemberMutation((userId: string) => api.members.remove(userId));
}

export function useDecideJoin() {
  const { api } = useSessionApi();
  return useMemberMutation(({ id, input }: { id: string; input: JoinDecisionInput }) => api.members.decideJoin(id, input));
}
