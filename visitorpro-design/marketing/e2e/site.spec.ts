import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** As in the build under test: with it, the Android test app is offered. */
const APK = process.env.ANDROID_APK_URL;
const PHONE = { width: 390, height: 844 };

const scrollTo = (page: Page, selector: string, extra = 0) =>
  page.evaluate(
    ([target, offset]) => {
      const top = document.querySelector(target)!.getBoundingClientRect().top + window.scrollY + offset;
      window.scrollTo({ top, behavior: 'instant' });
    },
    [selector, extra] as const,
  );

test('loads without errors, and every link on the page leads somewhere', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  await page.goto('/', { waitUntil: 'networkidle' });

  await expect(page.getByRole('heading', { level: 1 })).toContainText('Retire the paper register');
  const broken = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLAnchorElement>('a')].filter((a) => {
      const href = a.getAttribute('href') ?? '';
      return href.startsWith('#') ? !document.getElementById(href.slice(1)) : !/^https:\/\/|^http:\/\/localhost:|^\/download\/|^\/[a-z][a-z/-]*$/.test(href);
    }).map((a) => a.outerHTML),
  );
  expect(broken).toEqual([]);
  expect(errors).toEqual([]);
});

test('the web console can be reached from the header and the footer', async ({ page }) => {
  await page.goto('/');
  for (const part of ['header', 'footer']) {
    await expect(page.locator(part).getByRole('link', { name: 'Console sign in' }).first()).toHaveAttribute('href', /^https?:/);
  }
});

test('on a phone the menu leads to the sections and the web console', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto('/');
  const header = page.locator('header');
  const toggle = header.getByRole('button', { name: 'Menu' });
  await expect(header.getByRole('link', { name: 'Console sign in' })).toBeHidden();
  await toggle.click();
  await expect(header.getByRole('link', { name: 'Console sign in' })).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');
  await expect(toggle).toBeFocused();
  await toggle.click();
  await header.getByRole('link', { name: 'Security' }).click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#security')).toBeInViewport();
});

test('without motion the download bar is inside the window', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 820, height: 900 });
  await page.goto('/');
  await scrollTo(page, '#why');
  await expect(page.getByRole('region', { name: 'Get the Visitor Pro app' })).toBeInViewport({ ratio: 1 });
});

test('unpublished apps are announced, not linked', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#app').getByText('Coming soon on the')).toBeVisible();
  await expect(page.getByRole('link', { name: /App Store|Google Play/ })).toHaveCount(0);
  if (!APK) await expect(page.getByRole('button', { name: /QR code/ })).toHaveCount(0);
});

test('the Android test app can be downloaded, by link and by QR code', async ({ page }) => {
  test.skip(!APK, 'built without ANDROID_APK_URL');
  await page.goto('/');
  await expect(page.locator('#app').getByRole('link', { name: /Download the test app/ })).toHaveAttribute('href', APK!);
  await expect(page.locator('#start').getByRole('link', { name: 'Get the Android app' })).toHaveAttribute('href', APK!);
  await scrollTo(page, '#why');
  await page.getByRole('button', { name: /QR code/ }).click();
  await expect(page.getByRole('dialog', { name: /QR code/ })).toBeVisible();
});

test('the dark theme is remembered and there from the first paint', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Switch to the dark theme' }).click();
  await expect(page.locator('#vp-root')).toHaveClass(/vp-theme-dark/);
  await page.reload({ waitUntil: 'commit' });
  await expect(page.locator('#vp-root')).toHaveClass(/vp-theme-dark/);
  await page.getByRole('button', { name: 'Switch to the light theme' }).click();
  await expect(page.locator('#vp-root')).not.toHaveClass(/vp-theme-dark/);
});

test('picking a step shows its screen', async ({ page }) => {
  await page.goto('/');
  const how = page.locator('#how');
  await how.getByRole('button', { name: /The guard scans at the gate/ }).click();
  await expect(how.locator('.vp-phonef')).toContainText('Scan gate pass');
  await how.getByRole('button', { name: /Invite or register/ }).click();
  await expect(how.locator('.vp-phonef')).not.toContainText('Scan gate pass');
});

test('the tour follows the scroll on a wide window', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.vp-apptrack')).toHaveClass(/vp-sm/);
  await scrollTo(page, '.vp-apptrack', 3 * 420);
  await expect(page.getByText('Step 4 of 7')).toBeVisible();
  await page.locator('#app').getByRole('button', { name: /^Alerts and emergency/ }).click();
  await expect(page.getByText('Step 7 of 7')).toBeVisible();
});

test('the tour can be paused on a phone', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto('/');
  await page.getByRole('button', { name: 'Pause tour' }).click();
  await expect(page.getByRole('button', { name: 'Play tour' })).toBeVisible();
  await page.locator('#app').getByRole('button', { name: 'Go to Gate passes' }).click();
  await expect(page.getByText('Step 4 of 7')).toBeVisible();
});

test('the console preview and the playbooks switch', async ({ page }) => {
  await page.goto('/');
  const reports = page.locator('#console').getByRole('button', { name: 'Reports', exact: true });
  await reports.click();
  await expect(reports).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#orgs').getByRole('button', { name: /Residential/ }).click();
  await expect(page.locator('#orgs').getByText('Playbook', { exact: true }).locator('..')).toContainText('Residential');
});

test('the download bar comes after the hero and can be closed', async ({ page }) => {
  await page.goto('/');
  const bar = page.getByRole('region', { name: 'Get the Visitor Pro app' });
  await expect(bar).not.toBeInViewport();
  await scrollTo(page, '#why');
  await expect(bar).toBeInViewport();
  await page.getByRole('button', { name: 'Hide this bar' }).click();
  await expect(bar).toHaveCount(0);
});

for (const width of [320, 390, 768, 1024, 1920]) {
  test(`nothing scrolls sideways at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    // A word taller than its letters has broken over two lines.
    const broken = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('#start h2 .vp-wv')].filter((word) => new Set([...word.children].map((l) => (l as HTMLElement).offsetTop)).size > 1).map((word) => word.textContent),
    );
    expect(broken).toEqual([]);
  });
}

for (const theme of ['light', 'dark']) {
  for (const viewport of [{ width: 1440, height: 900 }, PHONE]) {
    test(`accessibility: ${theme}, ${viewport.width}px`, async ({ page }) => {
      await page.setViewportSize(viewport);
      // Without motion every text is at its final color and opacity, which the contrast check needs.
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.addInitScript((value) => localStorage.setItem('vp-theme', value), theme);
      await page.goto('/', { waitUntil: 'networkidle' });
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')} ${n.any[0]?.message ?? ''}`))).toEqual([]);
    });
  }
}

test('endless animations rest while their section is out of sight and run again in view', async ({ page }) => {
  await page.goto('/');
  const running = (selector: string) =>
    page.locator(selector).evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.timeline === document.timeline && a.effect?.getComputedTiming().iterations === Infinity && a.playState === 'running').length);
  await expect.poll(() => running('#top')).toBeGreaterThan(0);
  await expect.poll(() => running('#security')).toBe(0);
  await scrollTo(page, '#security');
  await expect.poll(() => running('#security')).toBeGreaterThan(0);
  await expect.poll(() => running('#top')).toBe(0);
});
