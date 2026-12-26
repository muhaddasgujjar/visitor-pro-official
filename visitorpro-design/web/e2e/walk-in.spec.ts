import { expect, test } from '@playwright/test';

import { ADMIN, apiAs, settleVisit, signIn } from './stack';

// Chrome's test camera: a moving picture, with the permission granted.
test.use({ launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } });

const made: string[] = [];
test.afterEach(async () => {
  for (const id of made.splice(0)) await settleVisit(id);
});

test('reception registers a walk-in with photos from the camera', async ({ page }) => {
  const digits = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join('');
  const name = `Walkin Visitor ${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  const cnic = `35202${digits(8)}`;
  await signIn(page, ADMIN);
  // From the dashboard, as reception would: the camera must be allowed on the page they started on.
  await page.getByRole('main').or(page.locator('header')).getByRole('link', { name: 'Register walk-in' }).first().click();
  await expect(page.getByRole('heading', { name: 'Register walk-in', level: 1 })).toBeVisible();

  await page.getByLabel('Full name').fill(name);
  await page.getByLabel('Mobile number').fill(`+92300${digits(7)}`);
  await page.getByLabel('Meeting').selectOption({ index: 1 });
  await page.getByLabel('Purpose of visit').selectOption({ index: 1 });
  await page.getByLabel('ID number').fill(cnic);
  for (const label of ['Photo of the ID', 'Visitor photo']) {
    const box = page.getByRole('group', { name: label });
    await box.getByRole('button', { name: 'Use camera' }).click();
    await box.getByRole('button', { name: 'Take photo' }).click();
    await expect(box.getByAltText(`${label}, as it will be saved`)).toBeVisible();
  }
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Check in and issue pass' }).click();

  await expect(page.getByRole('heading', { name: `${name} is checked in` })).toBeVisible();
  await expect(page.getByRole('img', { name: /^QR code of pass / })).toBeVisible();
  await expect(page.locator('body')).not.toContainText(cnic.slice(5, 12)); // the full ID is gone from the page

  const { call } = await apiAs(ADMIN);
  const { items } = await call<{ items: { id: string; status: string }[] }>('GET', `/visits?q=${encodeURIComponent(name)}`);
  made.push(...items.map((v) => v.id));
  expect(items).toHaveLength(1);
  expect(items[0]!.status).toBe('on_site');
  // Both photos reached the file store, as real JPEGs under the size limit.
  const visit = await call<{ photoKey: string; idImageKey: string }>('GET', `/visits/${items[0]!.id}`);
  for (const key of [visit.photoKey, visit.idImageKey]) {
    const { url } = await call<{ url: string }>('GET', `/files/${encodeURIComponent(key)}`);
    const file = new Uint8Array(await (await fetch(url)).arrayBuffer());
    expect([...file.slice(0, 2)]).toEqual([0xff, 0xd8]);
    expect(file.length).toBeLessThan(300 * 1024);
  }
});
