import { QueryClient } from '@tanstack/react-query';

import { isApiError } from '@/api/errors';

/** One client for the app, so sign-out and organization switches can drop cached data. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Do not hammer the API on errors the user cannot fix by waiting.
      retry: (count, error) => count < 1 && (!isApiError(error) || error.status >= 500 || error.code === 'network'),
    },
  },
});

/** Query keys for organization data always start with ['org', orgId], so a switch never shows another org's data. */
export const orgKey = (orgId: string | null, ...rest: unknown[]) => ['org', orgId, ...rest] as const;
