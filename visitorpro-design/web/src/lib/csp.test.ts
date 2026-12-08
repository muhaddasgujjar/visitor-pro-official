// @vitest-environment node
import { buildCsp, newNonce } from './csp';

const dir = (csp: string, name: string) => csp.split('; ').find((d) => d.startsWith(`${name} `)) ?? '';

describe('the content security policy', () => {
  it('runs only scripts with this response nonce in production', () => {
    const csp = buildCsp({ nonce: 'abc', apiUrl: 'https://api.visitorpro.app/v1', dev: false });
    expect(dir(csp, 'script-src')).toBe(`script-src 'self' 'nonce-abc' 'strict-dynamic'`);
    expect(dir(csp, 'style-src')).not.toContain('unsafe-inline');
    expect(csp).toContain(`frame-ancestors 'none'`);
    expect(csp).toContain(`object-src 'none'`);
    expect(csp).toContain('upgrade-insecure-requests');
  });

  it('may connect only to itself and the API, over HTTP and the WebSocket', () => {
    const csp = buildCsp({ nonce: 'n', apiUrl: 'https://api.visitorpro.app/v1', filesOrigin: 'https://files.visitorpro.app', dev: false });
    expect(dir(csp, 'connect-src')).toBe(`connect-src 'self' https://api.visitorpro.app wss://api.visitorpro.app https://files.visitorpro.app`);
    expect(dir(csp, 'img-src')).toContain('https://files.visitorpro.app');
    const local = buildCsp({ nonce: 'n', apiUrl: 'http://localhost:3000/v1', dev: true });
    expect(dir(local, 'connect-src')).toBe(`connect-src 'self' http://localhost:3000 ws://localhost:3000`);
    expect(local).not.toContain('upgrade-insecure-requests');
    expect(buildCsp({ nonce: 'n', apiUrl: 'http://localhost:3000/v1', dev: false })).not.toContain('upgrade-insecure-requests');
  });

  it('makes a new nonce each time', () => {
    expect(newNonce()).not.toBe(newNonce());
  });
});
