import { useQuery } from '@tanstack/react-query';

import { api } from '@/api';
import { orgKey } from '@/lib/queryClient';
import { useActiveOrg } from '@/store/session';

import { getPlaybook } from './index';
import type { Playbook } from './types';

export const playbookKey = (orgId: string | null) => orgKey(orgId, 'playbook');

/**
 * The active organization's playbook (W5): the organization's own purposes, rules and scenarios when
 * an admin changed them in the web console. Until it loads, and when offline, the type's bundled
 * playbook stands in, so the gate never waits on it.
 */
export function useOrgPlaybook(): Playbook {
  const org = useActiveOrg();
  const orgId = org?.id ?? null;
  const fallback = getPlaybook(org?.type);
  const query = useQuery({
    queryKey: playbookKey(orgId),
    queryFn: () => api.playbook.get(),
    enabled: !!orgId,
    staleTime: 5 * 60_000,
  });
  const loaded = query.data?.playbook;
  // An answer for another type (the organization changed type a moment ago) is not used.
  return loaded && loaded.type === fallback.type ? loaded : fallback;
}
