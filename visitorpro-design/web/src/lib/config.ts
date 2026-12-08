/**
 * Where the API lives. The browser calls it directly with the access token (the API allows this
 * origin through CORS_ORIGINS); the session routes under /api/session call it from the server.
 */
const DEFAULT_API = 'http://localhost:3000/v1';

/** Inlined at build time, so it is the same for every visitor of one build. */
export const PUBLIC_API_URL = (process.env.NEXT_PUBLIC_API_URL ?? DEFAULT_API).replace(/\/$/, '');

/** Server side: the API as the Next.js server reaches it (in Docker, another host name). */
export function serverApiUrl(): string {
  return (process.env.API_URL ?? PUBLIC_API_URL).replace(/\/$/, '');
}

/** The WebSocket address for live updates (contract section 13). */
export function liveUrl(apiUrl: string = PUBLIC_API_URL): string {
  const u = new URL(apiUrl);
  u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:';
  u.pathname = `${u.pathname.replace(/\/$/, '')}/ws`;
  return u.toString();
}
