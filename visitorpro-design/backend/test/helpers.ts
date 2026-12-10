import { generateKeyPairSync, randomUUID, sign as cryptoSign } from 'node:crypto';

import type { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import { Client } from 'pg';
import request from 'supertest';

import { createApp } from '../src/app';
import { AuthService, type AuthResponse } from '../src/auth/auth.service';
import { GoogleVerifier } from '../src/auth/google';
import { Mailer } from '../src/auth/mailer';
import { loadEnv } from '../src/config/env';
import { MemoryTransport, TRANSPORT, type PushData } from '../src/delivery/transport';
import { OutboxWorker } from '../src/worker/outbox.worker';
import { WorkerModule } from '../src/worker/worker.module';
import { openapiDocument } from '../src/health/health.controller';
import { SEED, SEED_PASSWORD } from '../scripts/seed';

export { SEED, SEED_PASSWORD };

// ---------------------------------------------------------------------------------------------
// Contract: every response the tests see is checked against docs/openapi.yaml.
// ---------------------------------------------------------------------------------------------
type Json = Record<string, unknown>;
const doc = openapiDocument() as Json & { paths: Record<string, Record<string, Json>>; components: Json };

/** Re-roots local refs (#/components/...) at the document added to Ajv under the id "openapi". */
function reroot(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(reroot);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).map(([k, v]) => [k, k === '$ref' && typeof v === 'string' && v.startsWith('#/') ? `openapi${v}` : reroot(v)]),
  );
}

const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema({ $id: 'openapi', components: reroot(doc.components) });

const templates = Object.keys(doc.paths).map((template) => ({
  template,
  re: new RegExp(`^${template.replace(/\{[^}]+\}/g, '[^/]+')}$`),
}));

/** The operations a test touched, by "METHOD /template". */
export const touched = new Set<string>();

export function operationFor(method: string, path: string): { template: string; op: Json } | null {
  const bare = path.split('?')[0]!.replace(/^\/v1/, '');
  // Literal segments win over parameters (/members/lookup before /members/{userId}).
  const matches = templates.filter((t) => t.re.test(bare)).sort((a, b) => a.template.split('{').length - b.template.split('{').length);
  for (const m of matches) {
    const op = doc.paths[m.template]?.[method.toLowerCase()];
    if (op) return { template: m.template, op };
  }
  return null;
}

function resolveResponse(response: Json | undefined): Json | undefined {
  const ref = response?.$ref;
  if (typeof ref === 'string') return (doc.components.responses as Json)[ref.split('/').pop()!] as Json;
  return response;
}

export function assertContract(method: string, path: string, status: number, body: unknown, contentType?: string) {
  const found = operationFor(method, path);
  if (!found) throw new Error(`${method} ${path} is not in docs/openapi.yaml`);
  touched.add(`${method.toUpperCase()} ${found.template}`);
  const responses = found.op.responses as Json;
  const response = resolveResponse((responses[String(status)] ?? responses.default) as Json | undefined);
  if (!response) throw new Error(`${method} ${found.template}: status ${status} is not documented`);
  const content = response.content as Json | undefined;
  if (!content) {
    if (body !== undefined && body !== '' && !(typeof body === 'object' && body && !Object.keys(body).length)) {
      throw new Error(`${method} ${found.template} ${status}: documented without a body, got ${JSON.stringify(body)}`);
    }
    return;
  }
  const media = (content['application/json'] ?? content['text/csv']) as Json | undefined;
  // HTML pages and images (the pass card): the documented content type is the contract.
  if (!media) return;
  if (contentType && content['application/json'] && !contentType.includes('application/json')) {
    throw new Error(`${method} ${found.template} ${status}: expected JSON, got ${contentType}`);
  }
  const validate = ajv.compile(reroot(media.schema) as object);
  if (!validate(body)) {
    throw new Error(`${method} ${found.template} ${status} does not match the contract:\n${ajv.errorsText(validate.errors, { separator: '\n' })}\n${JSON.stringify(body, null, 2)}`);
  }
}

// ---------------------------------------------------------------------------------------------
// The app under test
// ---------------------------------------------------------------------------------------------
export type Call = {
  token?: string;
  org?: string;
  body?: unknown;
  key?: string | null;
  query?: Record<string, string>;
  headers?: Record<string, string>;
};

export type TestApp = {
  app: NestExpressApplication;
  mailer: Mailer;
  call: (method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, opts?: Call) => Promise<request.Response>;
  signIn: (username: string, password?: string) => Promise<AuthResponse>;
  /** The background worker, in this process (its schedule is not started: tests call drain). */
  worker: INestApplicationContext;
  /** Delivers everything due in the outbox. */
  drain: () => Promise<void>;
  /** Messages to visitors the worker sent (memory transport), oldest first. */
  messages: () => { channel: 'whatsapp' | 'sms' | 'email'; to: string; text: string }[];
  /** Pushes the worker sent, oldest first. */
  pushes: () => { token: string; title: string; body: string; data: PushData }[];
  close: () => Promise<void>;
};

export async function startApp(overrides: Record<string, string> = {}): Promise<TestApp> {
  const env = loadEnv({ ...process.env, ...overrides });
  const app = await createApp(env);
  await app.init();
  const worker = await NestFactory.createApplicationContext(WorkerModule.forRoot(env), { logger: process.env.WORKER_LOGS ? ['error', 'warn'] : false });
  const sent = (worker.get(TRANSPORT) as MemoryTransport).sent;
  const server = app.getHttpServer();
  const auth = app.get(AuthService);

  const call: TestApp['call'] = async (method, path, opts = {}) => {
    let req = request(server)[method.toLowerCase() as 'get'](`/v1${path}`);
    if (opts.query) req = req.query(opts.query);
    if (opts.token) req = req.set('Authorization', `Bearer ${opts.token}`);
    if (opts.org) req = req.set('X-Org-Id', opts.org);
    if (method !== 'GET' && opts.key !== null) req = req.set('Idempotency-Key', opts.key ?? randomUUID());
    for (const [k, v] of Object.entries(opts.headers ?? {})) req = req.set(k, v);
    const res = opts.body !== undefined ? await req.send(opts.body as object) : await req;
    // A text response (CSV) is in res.text; supertest leaves res.body empty for it.
    const json = /json/.test(String(res.headers['content-type'] ?? ''));
    assertContract(method, path, res.status, json || res.text === undefined ? res.body : res.text, res.headers['content-type']);
    return res;
  };

  return {
    app,
    mailer: app.get(Mailer),
    call,
    // Signs in through the service, not the route: the route's rate limit is tested on its own.
    signIn: (username, password = SEED_PASSWORD) => auth.login({ username, password }),
    worker,
    drain: async () => {
      const outbox = worker.get(OutboxWorker);
      while ((await outbox.drain()) > 0);
    },
    messages: () => sent.flatMap((s) => (s.kind === 'push' ? [] : [{ channel: s.kind, to: s.to, text: s.text }])),
    pushes: () => sent.flatMap((s) => (s.kind === 'push' ? [{ token: s.token, title: s.title, body: s.body, data: s.data }] : [])),
    close: async () => {
      await worker.close();
      await app.close();
    },
  };
}

/** A unique, valid username (Jest runs files in parallel workers, so no counters). */
export function uniqueName(prefix = 'u'): string {
  return `${prefix}${randomUUID().replace(/-/g, '').slice(0, 20)}`;
}

export type Person = { id: string; username: string; token: string; refreshToken: string };

/** Signs up a new account through the API. */
export async function newAccount(t: TestApp, name = 'Test Person'): Promise<Person> {
  const username = uniqueName();
  const res = await t.call('POST', '/auth/signup', { body: { username, email: `${username}@example.com`, password: 'password123', name } });
  if (res.status !== 201) throw new Error(`signup failed: ${JSON.stringify(res.body)}`);
  return { id: res.body.user.id, username, token: res.body.tokens.accessToken, refreshToken: res.body.tokens.refreshToken };
}

export type FreshOrg = { orgId: string; siteId: string; code: string; admin: Person; staff: Person; guard: Person };

/** A new organization of its own, so a test file can change it without touching the seed. */
export async function freshOrg(t: TestApp): Promise<FreshOrg> {
  const admin = await newAccount(t, 'Ayesha Admin');
  const res = await t.call('POST', '/orgs', { token: admin.token, body: { name: `Org ${uniqueName('o')}`, type: 'office', size: '1-10', siteName: 'Front Desk' } });
  if (res.status !== 201) throw new Error(`create org failed: ${JSON.stringify(res.body)}`);
  const orgId = res.body.id as string;
  const staff = await newAccount(t, 'Saad Staff');
  const guard = await newAccount(t, 'Ghulam Guard');
  for (const [p, role] of [[staff, 'staff'], [guard, 'guard']] as const) {
    const add = await t.call('POST', '/members', { token: admin.token, org: orgId, body: { username: p.username, role } });
    if (add.status !== 201) throw new Error(`add member failed: ${JSON.stringify(add.body)}`);
  }
  return { orgId, siteId: res.body.sites[0].id, code: res.body.code, admin, staff, guard };
}

// ---------------------------------------------------------------------------------------------
// Direct SQL, as the app role (row-level security applies) or the owner (it does not)
// ---------------------------------------------------------------------------------------------
export async function sqlAs<T>(role: 'app' | 'owner', fn: (c: Client) => Promise<T>): Promise<T> {
  const url = role === 'app' ? process.env.DATABASE_URL! : process.env.DATABASE_OWNER_URL!;
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

/** Runs statements as the app role inside a transaction with app.user_id and app.org_id set, then rolls back. */
export async function asTenant<T>(scope: { userId?: string; orgId?: string }, fn: (c: Client) => Promise<T>): Promise<T> {
  return sqlAs('app', async (c) => {
    await c.query('begin');
    try {
      await c.query("select set_config('app.user_id', $1, true), set_config('app.org_id', $2, true)", [scope.userId ?? '', scope.orgId ?? '']);
      return await fn(c);
    } finally {
      await c.query('rollback');
    }
  });
}

/** Expects a statement to fail with a Postgres error code (42501 permission denied / RLS, 23503 FK). */
export async function expectPgError(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toMatchObject({ code });
}

// ----- Google sign-in -----

const googleKey = generateKeyPairSync('rsa', { modulusLength: 2048 });
export const GOOGLE_TEST_CLIENT = 'test-client.apps.googleusercontent.com';

/**
 * A Google ID token signed with a test key, which the app's verifier is set to trust. Claims can be
 * overridden (aud, exp, email_verified…) to test the checks.
 */
export function googleToken(t: TestApp, claims: Record<string, unknown> = {}, kid = 'test-kid'): string {
  t.app.get(GoogleVerifier).keys = async (k) => (k === 'test-kid' ? googleKey.publicKey : null);
  const now = Math.floor(Date.now() / 1000);
  const body = {
    iss: 'https://accounts.google.com', aud: GOOGLE_TEST_CLIENT, sub: `g-${randomUUID()}`, email: `${uniqueName('g')}@gmail.com`,
    email_verified: true, name: 'Gul Google', iat: now, exp: now + 3600, ...claims,
  };
  const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = `${enc({ alg: 'RS256', kid, typ: 'JWT' })}.${enc(body)}`;
  return `${head}.${cryptoSign('RSA-SHA256', Buffer.from(head), googleKey.privateKey).toString('base64url')}`;
}
