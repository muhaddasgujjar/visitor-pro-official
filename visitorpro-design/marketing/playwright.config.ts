import { defineConfig } from '@playwright/test';

/** Browser tests against the production build: run `npm run build` first. Uses the installed Chrome. */
export default defineConfig({
  testDir: './e2e',
  timeout: 40_000,
  fullyParallel: true,
  workers: 3,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:3002',
    channel: 'chrome',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: { command: 'npm run start', url: 'http://localhost:3002', reuseExistingServer: !process.env.CI },
});
