// @vitest-environment node
import { readFileSync } from 'node:fs';

import { TOKENS_CSS, TOKENS_JSON, tokensCss } from '../../scripts/tokens.mjs';

it('the theme matches the design tokens shared with the mobile app (run npm run tokens)', () => {
  const tokens = JSON.parse(readFileSync(TOKENS_JSON, 'utf8'));
  expect(readFileSync(TOKENS_CSS, 'utf8').replace(/\r\n/g, '\n')).toBe(tokensCss(tokens));
  expect(tokensCss(tokens)).toContain(`--color-primary: ${tokens.color.primary};`);
});
