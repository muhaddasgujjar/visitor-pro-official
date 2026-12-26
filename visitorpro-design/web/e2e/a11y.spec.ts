import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { ADMIN, signIn } from './stack';

// Pages fade in: without this the scan can measure the contrast of half-faded text.
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const PAGES = ['/', '/visitors', '/register', '/pre-registrations', '/equipment', '/watchlist', '/team', '/reports', '/audit', '/front-desk', '/playbook', '/settings'];

async function violations(page: import('@playwright/test').Page) {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  // Serious and critical problems fail the run; the rest are listed in the report.
  return result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id} (${v.impact}): ${v.help} — ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`);
}

test('the sign-in page has no serious accessibility problems', async ({ page }) => {
  await page.goto('/sign-in');
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  expect(await violations(page)).toEqual([]);
});

test('every console page has no serious accessibility problems', async ({ page }) => {
  await signIn(page, ADMIN);
  await expect(page.getByRole('heading', { name: /^Good (morning|afternoon|evening), /, level: 1 })).toBeVisible();
  const found: Record<string, string[]> = {};
  for (const path of PAGES) {
    await page.goto(path);
    await expect(page.getByRole('status').filter({ hasText: 'Loading' })).toHaveCount(0);
    const v = await violations(page);
    if (v.length) found[path] = v;
  }
  expect(found).toEqual({});
});
