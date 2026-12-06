/**
 * Milestone 8, performance: the mock server (MSW, handlers and seed data) is loaded on first use, and
 * only when EXPO_PUBLIC_API_URL is not set. A build against the real API never runs it at start-up.
 */
type MockRuntime = typeof import('@/mocks/runtime');

let runtime: MockRuntime | null = null;

export function loadMockServer(): MockRuntime {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  runtime ??= require('@/mocks/runtime') as MockRuntime;
  return runtime;
}
