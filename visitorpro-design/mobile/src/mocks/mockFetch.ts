import type { RequestHandler } from 'msw';
import { getResponse } from 'msw/utils/get-response';

import type { FetchLike } from '@/api/client';

import { handlers } from './handlers';

type MockFetchOptions = { latencyMs?: number; handlerList?: RequestHandler[] };

/** Tests and the dev menu can cut the mock network: requests then fail like a phone without signal. */
export const mockNetwork = { online: true };

/**
 * A fetch that answers from the MSW handlers in-process. Used in the app while the backend
 * does not exist: it needs no service worker or network interception, so it runs in Expo Go.
 * Unknown routes return 404 {code:'not_found'} like the real API.
 */
export function createMockFetch({ latencyMs = 250, handlerList = handlers }: MockFetchOptions = {}): FetchLike {
  return async (input, init) => {
    if (!mockNetwork.online) throw new TypeError('Network request failed');
    const request = new Request(input, init);
    if (latencyMs > 0) await new Promise((resolve) => setTimeout(resolve, latencyMs));
    const response = await getResponse(handlerList, request);
    return (
      response ??
      new Response(JSON.stringify({ code: 'not_found', message: `No mock route for ${request.method} ${request.url}` }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      })
    );
  };
}
