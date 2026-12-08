/** CORS: off unless CORS_ORIGINS lists the origin (the web preview in local development). */
import request from 'supertest';

import { startApp, type TestApp } from './helpers';

const preflight = (t: TestApp, origin: string) =>
  request(t.app.getHttpServer())
    .options('/v1/auth/login')
    .set('Origin', origin)
    .set('Access-Control-Request-Method', 'POST')
    .set('Access-Control-Request-Headers', 'content-type,idempotency-key,x-org-id,authorization');

describe('with no CORS_ORIGINS', () => {
  let t: TestApp;
  beforeAll(async () => (t = await startApp({ CORS_ORIGINS: '' })));
  afterAll(() => t.close());
  it('sends no CORS headers', async () => {
    const res = await preflight(t, 'http://localhost:8082');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('with CORS_ORIGINS set', () => {
  let t: TestApp;
  beforeAll(async () => (t = await startApp({ CORS_ORIGINS: 'http://localhost:8082' })));
  afterAll(() => t.close());
  it('allows the listed origin with the app headers', async () => {
    const res = await preflight(t, 'http://localhost:8082');
    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:8082');
    expect(res.headers['access-control-allow-headers']).toBe('Authorization,Content-Type,Idempotency-Key,X-Org-Id');
    const health = await request(t.app.getHttpServer()).get('/v1/health').set('Origin', 'http://localhost:8082');
    expect(health.headers['access-control-expose-headers']).toContain('Idempotent-Replay');
  });
  it('does not allow another origin', async () => {
    const res = await preflight(t, 'https://evil.example.com');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});
