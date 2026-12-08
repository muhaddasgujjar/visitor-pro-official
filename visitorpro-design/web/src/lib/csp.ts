/**
 * The Content-Security-Policy for every page. Scripts run only with this response's nonce, so an
 * injected <script> cannot run even if some text slipped through unescaped; the access token lives in
 * memory and this is what keeps other code from reading it. The page may connect only to itself and
 * the API (HTTP and WebSocket); images may also come from the file store's signed URLs.
 */
export type CspOptions = { nonce: string; apiUrl: string; filesOrigin?: string | null; dev: boolean };

export function buildCsp({ nonce, apiUrl, filesOrigin, dev }: CspOptions): string {
  const api = new URL(apiUrl);
  const ws = `${api.protocol === 'https:' ? 'wss:' : 'ws:'}//${api.host}`;
  const files = filesOrigin ? ` ${filesOrigin}` : '';
  const directives = [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? ` 'unsafe-eval'` : ''}`,
    // Next.js tags its own <style> elements with the nonce; style="" attributes (chart bar heights) are allowed.
    `style-src 'self' 'nonce-${nonce}'${dev ? ` 'unsafe-inline'` : ''}`,
    `style-src-attr 'unsafe-inline'`,
    `img-src 'self' blob: data:${files}`,
    `font-src 'self'`,
    `connect-src 'self' ${api.origin} ${ws}${files}`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
    // Production runs on HTTPS; a production build tried against a local http:// API does not upgrade.
    ...(dev || api.protocol !== 'https:' ? [] : ['upgrade-insecure-requests']),
  ];
  return directives.join('; ');
}

export function newNonce(): string {
  return Buffer.from(crypto.randomUUID()).toString('base64');
}
