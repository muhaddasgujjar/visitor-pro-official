import { useMutation, useQueryClient } from '@tanstack/react-query';

import { api } from '@/api';
import type { Settings } from '@/api/schema';
import { orgKey } from '@/lib/queryClient';
import { useSessionStore } from '@/store/session';

/**
 * Saves workspace settings (admin). The server writes the audit entries; the photo policy and the
 * retention are also on the organization record the session keeps, so those are updated too.
 */
export function useUpdateSettings() {
  const orgId = useSessionStore((s) => s.orgId);
  const client = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<Settings>) => api.settings.update(patch),
    onSuccess: (next) => {
      client.setQueryData(orgKey(orgId, 'settings'), next);
      useSessionStore.setState((st) => ({ orgs: st.orgs.map((o) => (o.id === orgId ? { ...o, photoPolicy: next.photoPolicy, retentionDays: next.retentionDays } : o)) }));
    },
  });
}
