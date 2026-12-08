import { NextResponse, type NextRequest } from 'next/server';

import { PUBLIC_API_URL } from '~/lib/config';
import { buildCsp, newNonce } from '~/lib/csp';

/** Adds a fresh CSP nonce to every page response; Next.js puts it on its own scripts. */
export function proxy(request: NextRequest) {
  const csp = buildCsp({
    nonce: newNonce(),
    apiUrl: PUBLIC_API_URL,
    filesOrigin: process.env.NEXT_PUBLIC_FILES_ORIGIN ?? null,
    dev: process.env.NODE_ENV === 'development',
  });
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('Content-Security-Policy', csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  matcher: [
    {
      source: '/((?!api|_next/static|_next/image|favicon.ico).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
