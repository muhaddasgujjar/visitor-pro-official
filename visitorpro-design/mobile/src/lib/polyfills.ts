/**
 * Web APIs the mock server (MSW) and API client rely on that React Native lacks or implements partially.
 * Loaded by index.ts before Expo Router evaluates any route, so every module sees them at import time.
 *
 * What React Native 0.88 itself provides on Hermes (and so is not polyfilled here): Event, EventTarget,
 * CustomEvent, fetch/Headers/Request/Response (whatwg-fetch), AbortController, Blob, FormData,
 * WebSocket, XMLHttpRequest, timers, queueMicrotask, performance. src/mocks/__tests__/hermesGlobals.test.ts
 * loads the mock server with every other non-ECMAScript global removed, so a new need fails in CI.
 */
import 'react-native-url-polyfill/auto';
import 'fast-text-encoding';

// Typed loosely on purpose: the DOM typings say MessageEvent always exists, which is what is not true here.
const g = globalThis as unknown as { MessageEvent?: unknown; Event?: typeof Event };

/**
 * MSW 3 depends on rettime, which declares `class TypedEvent extends MessageEvent` when it loads.
 * Hermes has no MessageEvent, so without this every module importing MSW throws on a phone (Expo Go
 * showed "Property 'MessageEvent' doesn't exist" and then every route as missing its default export).
 * Built on React Native's own Event; only the fields MSW and rettime use (`data`, plus the standard
 * read-only ones).
 */
if (typeof g.MessageEvent === 'undefined' && typeof g.Event === 'function') {
  const BaseEvent = g.Event;
  class MessageEventPolyfill<T = unknown> extends BaseEvent {
    readonly data: T;
    readonly origin: string;
    readonly lastEventId: string;
    readonly source: null;
    readonly ports: readonly unknown[];

    constructor(type: string, init: { data?: T; origin?: string; lastEventId?: string; bubbles?: boolean; cancelable?: boolean; composed?: boolean } = {}) {
      super(type, init);
      this.data = init.data as T;
      this.origin = init.origin ?? '';
      this.lastEventId = init.lastEventId ?? '';
      this.source = null;
      this.ports = [];
    }
  }
  g.MessageEvent = MessageEventPolyfill;
}

/**
 * Hermes' own Promise has no `withResolvers` (ES2024). MSW's request controller calls it for every
 * request, so without this every mock request threw and the app showed "No connection" while the
 * phone was online. The test removes it (with other recent built-ins Hermes may lack) to keep this covered.
 */
type WithResolvers = <T>() => { promise: Promise<T>; resolve: (value: T | PromiseLike<T>) => void; reject: (reason?: unknown) => void };
const PromiseCtor = Promise as unknown as { withResolvers?: WithResolvers };
if (typeof PromiseCtor.withResolvers !== 'function') {
  Object.defineProperty(Promise, 'withResolvers', {
    configurable: true,
    writable: true,
    value: function withResolvers<T>() {
      let resolve!: (value: T | PromiseLike<T>) => void;
      let reject!: (reason?: unknown) => void;
      const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
      });
      return { promise, resolve, reject };
    },
  });
}
