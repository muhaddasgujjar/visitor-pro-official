import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

/**
 * `@/` reaches into the mobile app's source. Only modules that are plain TypeScript (no React Native,
 * no Expo) may be imported from there; anything else would break the web build. Tests may also use
 * the mobile app's mock API, which follows the same contract as the real one.
 */
const SHARED = ['api/client', 'api/schema', 'api/errors', 'i18n', 'lib/permissions', 'lib/shareLink', 'lib/validation', 'features/playbooks', 'features/playbooks/types', 'features/visitors/consent'];
const TEST_ONLY = ['mocks/db', 'mocks/mockFetch', 'mocks/runtime'];

const only = (allowed) => ({
  'no-restricted-imports': [
    'error',
    {
      patterns: [
        {
          regex: `^@/(?!(${allowed.map((s) => s.replace(/\//g, '\/')).join('|')})$)`,
          message: 'Only the shared, platform-free mobile modules may be imported with @/ (see eslint.config.mjs).',
        },
      ],
    },
  ],
});

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  { files: ['src/**/*.{ts,tsx}'], rules: only(SHARED) },
  { files: ['src/**/*.test.{ts,tsx}', 'src/test/**'], rules: only([...SHARED, ...TEST_ONLY]) },
  globalIgnores(['.next/**', 'out/**', 'build/**', 'next-env.d.ts']),
]);
