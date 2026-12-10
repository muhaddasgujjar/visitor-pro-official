import { expect, test } from '@playwright/test';

import { ADMIN, inviteVisitor, settleVisit, signIn } from './stack';

const made: string[] = [];
test.afterEach(async () => {
  for (const id of made.splice(0)) await settleVisit(id);
});

test('the front desk checks a pre-registered visitor in and out', async ({ page }) => {
  const v = await inviteVisitor();
  made.push(v.visitId);
  const first = v.name.split(' ')[0]!;
  await signIn(page, ADMIN);
  await page.goto('/front-desk');

  // Find by pass number, as a visitor reading it out at the desk.
  await page.getByLabel('Pass number or visitor code').fill(v.passNumber);
  await page.getByRole('button', { name: 'Find' }).click();
  const found = page.getByRole('group', { name: 'Pass found' });
  await expect(found).toBeVisible();
  await expect(found).toContainText(first);
  await expect(found).not.toContainText(v.name); // the surname stays hidden on the display
  await found.getByRole('button', { name: 'Check in' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'is checked in.' })).toBeVisible();

  // Now on site: search the lists by the visitor's name and check out.
  await page.getByLabel('Search today’s visitors').fill(v.name);
  const onSite = page.getByRole('list', { name: 'On site' });
  await onSite.getByRole('button', { name: /^Check out: / }).click();
  await expect(page.getByRole('status').filter({ hasText: 'is checked out.' })).toBeVisible();
  await expect(onSite).toHaveCount(0);
});
