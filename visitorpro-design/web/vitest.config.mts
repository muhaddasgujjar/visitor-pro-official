import path from 'node:path';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/** `@/` is the mobile app's source (shared client, types, mock API); `~/` is the dashboard's own. */
export default defineConfig({
  plugins: [react()],
  // One tsconfig for every file. Otherwise the shared mobile files are compiled with the mobile app's
  // tsconfig, which extends expo/tsconfig.base, and CI installs only this folder.
  tsconfig: './tsconfig.json',
  resolve: {
    alias: [
      { find: /^~\/(.*)$/, replacement: path.resolve(import.meta.dirname, 'src/$1') },
      { find: /^@\/(.*)$/, replacement: path.resolve(import.meta.dirname, '../mobile/src/$1') },
    ],
    // The mobile mocks import msw: use the dashboard's copy (CI installs only this folder).
    dedupe: ['msw'],
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    restoreMocks: true,
  },
});
