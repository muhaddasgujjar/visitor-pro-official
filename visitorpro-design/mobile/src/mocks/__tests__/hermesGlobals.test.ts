/**
 * The mock server runs inside the app on Hermes, which has far fewer globals than Node (where Jest runs).
 * A hand-picked list of "missing" globals let MSW 3's need for MessageEvent through to the phone, so this
 * test derives the list instead:
 *
 *   removed = (globals of a real Node process) − (ECMAScript built-ins) − (what React Native installs)
 *
 * and replaces the ones React Native does install with React Native's own implementations
 * (its DOM Event classes, its fetch, its AbortController). It then loads src/lib/polyfills.ts, exactly
 * as index.ts does on a phone, and drives the mock server through the real API client. Any global MSW
 * (or our code) needs that Hermes lacks and the polyfills do not supply fails here, not in Expo Go.
 */
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';

/** Installed by React Native 0.88 (Libraries/Core/setUp*.js, src/private/setup/setUpDOM.js) on Hermes. */
const PROVIDED_BY_REACT_NATIVE = new Set([
  // timers and scheduling
  'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'queueMicrotask',
  'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback',
  // networking (replaced below with React Native's implementations)
  'fetch', 'Headers', 'Request', 'Response', 'FormData', 'Blob', 'File', 'FileReader', 'WebSocket', 'XMLHttpRequest',
  'AbortController', 'AbortSignal',
  // DOM events (replaced below)
  'Event', 'EventTarget', 'CustomEvent',
  // misc
  'console', 'performance', 'navigator', 'global', 'process', 'alert',
]);

/**
 * Needed by Jest itself while this test runs; app code never relies on them. React Native's `process`
 * has only `env.NODE_ENV`, but Jest's module loader reads Node's `process`, so it stays.
 */
const KEEP_FOR_JEST = new Set(['Buffer', 'require', 'module', 'exports', '__filename', '__dirname', 'expect', 'jest']);

const ecmascript = new Set(vm.runInNewContext('Object.getOwnPropertyNames(globalThis)') as string[]);
const nodeGlobals = JSON.parse(
  execFileSync(process.execPath, ['-p', 'JSON.stringify(Object.getOwnPropertyNames(globalThis))'], { encoding: 'utf8' }),
) as string[];
const missingOnHermes = nodeGlobals.filter((n) => !ecmascript.has(n) && !PROVIDED_BY_REACT_NATIVE.has(n) && !KEEP_FOR_JEST.has(n));

/**
 * Recent ECMAScript built-ins Node has but Hermes may lack. The globals check above cannot see these
 * (they live on standard objects), and MSW's use of Promise.withResolvers got past it to the phone.
 * Removing one Hermes does have only makes the test stricter; the polyfills add one only when missing.
 */
const RECENT_BUILTINS: [object, string][] = [
  [Promise, 'withResolvers'],
  [Promise, 'try'],
  [Array, 'fromAsync'],
  [Object, 'groupBy'],
  [Map, 'groupBy'],
  [Array.prototype, 'toSorted'],
  [Array.prototype, 'toReversed'],
  [Array.prototype, 'toSpliced'],
  [Array.prototype, 'with'],
  [Set.prototype, 'union'],
  [Set.prototype, 'intersection'],
  [Set.prototype, 'difference'],
  [Set.prototype, 'isSubsetOf'],
];

type Bag = Record<string, unknown>;
const g = globalThis as unknown as Bag;

function reactNativeImplementations(): Bag {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const fetchApi = require('react-native/Libraries/Network/fetch') as Bag;
  const implementations: Bag = {
    Event: (require('react-native/src/private/webapis/dom/events/Event') as Bag).default,
    EventTarget: (require('react-native/src/private/webapis/dom/events/EventTarget') as Bag).default,
    CustomEvent: (require('react-native/src/private/webapis/dom/events/CustomEvent') as Bag).default,
    AbortController: (require('react-native/src/private/webapis/dom/abort-api/AbortController') as Bag).AbortController,
    AbortSignal: (require('react-native/src/private/webapis/dom/abort-api/AbortSignal') as Bag).AbortSignal_public,
    fetch: fetchApi.fetch,
    Headers: fetchApi.Headers,
    Request: fetchApi.Request,
    Response: fetchApi.Response,
  };
  // A wrong export name would silently delete the global instead of replacing it.
  for (const [name, value] of Object.entries(implementations)) {
    if (typeof value !== 'function') throw new Error(`React Native implementation of ${name} not found`);
  }
  return implementations;
  /* eslint-enable @typescript-eslint/no-require-imports */
}

describe('mock server on a Hermes-like set of globals', () => {
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const swap = (name: string, value?: unknown) => {
    if (!saved.has(name)) saved.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    if (value === undefined) delete g[name];
    else Object.defineProperty(globalThis, name, { value, configurable: true, writable: true, enumerable: false });
  };

  const savedBuiltins: [object, string, PropertyDescriptor | undefined][] = [];

  beforeAll(() => {
    for (const [owner, key] of RECENT_BUILTINS) {
      savedBuiltins.push([owner, key, Object.getOwnPropertyDescriptor(owner, key)]);
      delete (owner as Bag)[key];
    }
    const rn = reactNativeImplementations();
    for (const name of missingOnHermes) swap(name);
    for (const [name, value] of Object.entries(rn)) swap(name, value);
  });

  afterAll(() => {
    for (const [owner, key, descriptor] of savedBuiltins) {
      if (descriptor) Object.defineProperty(owner, key, descriptor);
      else delete (owner as Bag)[key];
    }
    for (const [name, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete g[name];
    }
  });

  it('removes the globals Hermes lacks, including the one that broke Expo Go', () => {
    expect(missingOnHermes).toEqual(expect.arrayContaining(['MessageEvent', 'BroadcastChannel', 'ReadableStream', 'structuredClone', 'TextEncoder']));
    expect(typeof g.MessageEvent).toBe('undefined');
    expect('withResolvers' in Promise).toBe(false);
  });

  /* eslint-disable @typescript-eslint/no-require-imports */
  type Modules = {
    client: typeof import('@/api/client');
    db: typeof import('../db');
    handlers: typeof import('../handlers');
    mockFetch: typeof import('../mockFetch');
  };
  const loadOnHermesGlobals = (): Modules => {
    let modules: Modules | undefined;
    jest.isolateModules(() => {
      require('@/lib/polyfills');
      modules = {
        client: require('@/api/client'),
        db: require('../db'),
        handlers: require('../handlers'),
        mockFetch: require('../mockFetch'),
      };
    });
    return modules!;
  };
  /* eslint-enable @typescript-eslint/no-require-imports */

  it('loads the polyfills, then imports the mock server and answers requests', async () => {
    const { client: api, db, handlers, mockFetch } = loadOnHermesGlobals();
    let token: string | null = null;
    let n = 0;
    const client = api.createApiClient({
      baseUrl: handlers.MOCK_API_BASE,
      fetch: mockFetch.createMockFetch({ latencyMs: 0 }),
      getAccessToken: () => token,
      getOrgId: () => 'org_crescent',
      newIdempotencyKey: () => `hermes-${++n}`,
    });
    token = (await client.auth.login({ username: 'imran.shah', password: db.MOCK_PASSWORD })).tokens.accessToken;
    await client.visits.checkIn('v_sana');
    // Typed pass numbers (the scan screen's "Enter code manually"). Whether a seeded pass reads valid or
    // expired depends on the time of day, so only "found" versus "not found" is checked.
    const known = await client.passes.lookupCode({ code: 'VP-0468', siteId: null });
    const unknown = await client.passes.lookupCode({ code: 'VP-9999', siteId: null });
    const visits = (await client.visits.list({ status: 'on_site' })).items.length;
    expect(visits).toBe(4);
    expect(known.result).not.toBe('not_found');
    expect(unknown.result).toBe('not_found');
  });

  it('the polyfilled MessageEvent is a React Native Event carrying data', () => {
    loadOnHermesGlobals();
    const MessageEventImpl = g.MessageEvent as new (type: string, init?: { data?: unknown }) => { type: string; data: unknown };
    const event = new MessageEventImpl('message', { data: { ok: true } });
    expect(event).toBeInstanceOf(g.Event as new () => unknown);
    expect([event.type, event.data]).toEqual(['message', { ok: true }]);
  });
});

describe('entry point', () => {
  it('loads the polyfills before Expo Router evaluates any route', () => {
    /* eslint-disable @typescript-eslint/no-require-imports */
    const { readFileSync } = require('node:fs') as typeof import('node:fs');
    const { join } = require('node:path') as typeof import('node:path');
    /* eslint-enable @typescript-eslint/no-require-imports */
    const root = join(__dirname, '../../..');
    expect(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).main).toBe('index.ts');
    const imports = readFileSync(join(root, 'index.ts'), 'utf8').match(/^import .+$/gm);
    expect(imports).toEqual(["import './src/lib/polyfills';", "import 'expo-router/entry';"]);
  });
});
