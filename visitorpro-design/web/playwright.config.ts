import { defineConfig } from '@playwright/test';

/**
 * End-to-end tests against the whole stack: the API (docker compose in ../backend, with its seed data)
 * and the console's production build on port 3001. Start both first, then `npm run e2e`
 * (README "End-to-end tests"). The installed Chrome is used, so no browser download is needed.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3001',
    channel: 'chrome',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
