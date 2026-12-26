import { expect, test } from '@playwright/test';

import { ADMIN, GUARD, MIXED, ORG, signIn } from './stack';

test('an admin signs in, keeps the session across a reload and signs out', async ({ page }) => {
  await signIn(page, ADMIN);
  await expect(page.getByRole('heading', { name: /^Good (morning|afternoon|evening), /, level: 1 })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Organization' })).toHaveValue(/.+/);
  await page.reload();
  await expect(page.getByRole('heading', { name: /^Good (morning|afternoon|evening), /, level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/sign-in/);
  await page.goto('/visitors');
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fvisitors/);
});

test('a wrong password is refused without saying which part was wrong', async ({ page }) => {
  await page.goto('/sign-in');
  await page.getByLabel('Username').fill(ADMIN);
  await page.getByLabel('Password', { exact: true }).fill('not-the-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Wrong username or password.')).toBeVisible();
  await expect(page).toHaveURL(/\/sign-in/);
});

test('a guard is sent to the gate app', async ({ page }) => {
  await signIn(page, GUARD);
  await expect(page.getByRole('heading', { name: 'Use the VisitorPro app at the gate' })).toBeVisible();
  await expect(page.getByText(ORG)).toBeVisible();
});

test('a guard in one organization and an admin in another gets the console for the other', async ({ page }) => {
  await signIn(page, MIXED);
  await expect(page.getByRole('heading', { name: /^Good (morning|afternoon|evening), /, level: 1 })).toBeVisible();
  await expect(page.getByText('Lakeview', { exact: false }).first()).toBeVisible();
});
