import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext } from '@playwright/test';

/** What search engines get: the first HTML, without running the page's scripts. */
type Node = Record<string, unknown> & { '@type': string; '@id'?: string };
const pathOf = (url: string) => new URL(url).pathname;

async function sitemapPaths(request: APIRequestContext) {
  const xml = await (await request.get('/sitemap.xml')).text();
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => pathOf(m[1]!));
}
const one = (html: string, pattern: RegExp) => {
  const found = [...html.matchAll(new RegExp(pattern, 'g'))].map((m) => m[1]!);
  expect(found, String(pattern)).toHaveLength(1);
  return found[0]!;
};

test('every page in the sitemap answers with its own title, description, canonical, heading and preview', async ({ request }) => {
  const paths = await sitemapPaths(request);
  expect(paths).toHaveLength(11);
  const seen = new Set<string>();
  for (const path of paths) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.status(), path).toBe(200);
    const html = await res.text();
    const title = one(html, /<title>([^<]+)<\/title>/);
    const description = one(html, /<meta name="description" content="([^"]+)"/);
    expect(title.replaceAll('&amp;', '&').length, title).toBeLessThanOrEqual(70);
    expect(description.length, path).toBeGreaterThan(90);
    for (const text of [title, description]) {
      expect(seen.has(text), text).toBe(false);
      seen.add(text);
    }
    expect(pathOf(one(html, /<link rel="canonical" href="([^"]+)"/))).toBe(path);
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    expect(html).not.toMatch(/<meta name="robots"[^>]*noindex/);
    const image = await request.get(pathOf(one(html, /<meta property="og:image" content="([^"]+)"/)));
    expect(image.status()).toBe(200);
    expect(image.headers()['content-type']).toBe('image/png');
  }
});

test('the structured data is one connected graph that says what the page says', async ({ page, request }) => {
  for (const path of await sitemapPaths(request)) {
    await page.goto(path);
    const data = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!) as { '@graph': Node[] };
    const graph = data['@graph'];
    const ids = new Set(graph.map((n) => n['@id']));
    const refs = [...JSON.stringify(graph).matchAll(/\{"@id":"([^"]+)"\}/g)].map((m) => m[1]);
    expect(refs.filter((id) => !ids.has(id))).toEqual([]);
    const types = graph.map((n) => n['@type']);
    expect(types).toEqual(expect.arrayContaining(['Organization', 'WebSite', 'WebPage', 'SoftwareApplication', 'FAQPage']));
    expect(types.includes('BreadcrumbList')).toBe(path !== '/');
    // No price, rating or review until there is a real one.
    expect(JSON.stringify(graph)).not.toMatch(/"(offers|aggregateRating|review)"/);
    const faq = graph.find((n) => n['@type'] === 'FAQPage')!.mainEntity as { name: string; acceptedAnswer: { text: string } }[];
    const visible = await page.locator('.vp-faq details').evaluateAll((all) => all.map((d) => [d.querySelector('h3')!.textContent, d.querySelector('p')!.textContent]));
    expect(visible).toEqual(faq.map((f) => [f.name, f.acceptedAnswer.text]));
  }
});

test('robots.txt lets search in, keeps model training out and names the sitemap', async ({ request }) => {
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toMatch(/User-Agent: OAI-SearchBot\n(User-Agent: .*\n)*Allow: \//);
  expect(robots).toMatch(/User-Agent: GPTBot\nDisallow: \//);
  expect(robots).toMatch(/Sitemap: https?:\/\/.+\/sitemap\.xml/);
  expect((await request.get('/llms.txt')).status()).toBe(200);
});

test('an unknown address is a 404 that helps, not a copy of the home page', async ({ page }) => {
  for (const path of ['/nothing-here', '/visitor-management-software/nothing-here', '/og/nothing.png']) {
    expect((await page.goto(path))!.status(), path).toBe(404);
  }
  await page.goto('/nothing-here');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('This page does not exist');
  await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
});

test('the pages lead to each other, to the home page sections and to the console', async ({ page, request }) => {
  const paths = await sitemapPaths(request);
  const linked = new Set<string>();
  for (const path of paths) {
    await page.goto(path);
    const links = await page.locator('a').evaluateAll((all) => (all as HTMLAnchorElement[]).map((a) => a.getAttribute('href')!));
    for (const href of links) if (/^\/[a-z]/.test(href) && !href.startsWith('/download/')) linked.add(href);
  }
  expect(paths.filter((p) => p !== '/' && !linked.has(p))).toEqual([]);
  for (const href of linked) expect((await request.get(href)).status(), href).toBe(200);

  await page.goto('/qr-gate-pass');
  await expect(page.locator('header').getByRole('link', { name: 'Console sign in' }).first()).toHaveAttribute('href', /^https?:/);
  await page.locator('header').getByRole('link', { name: 'Security' }).first().click();
  await expect(page).toHaveURL(/\/#security$/);
});

for (const width of [320, 390, 768, 1280]) {
  test(`the longer pages fit at ${width}px`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of await sitemapPaths(request)) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(width);
    }
  });
}

for (const theme of ['light', 'dark']) {
  test(`accessibility of the longer pages: ${theme}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript((value) => localStorage.setItem('vp-theme', value), theme);
    for (const path of ['/visitor-management-software', '/qr-gate-pass', '/visitor-management-software/schools', '/nothing-here']) {
      await page.goto(path, { waitUntil: 'networkidle' });
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze();
      expect(violations.flatMap((v) => v.nodes.map((n) => `${path} ${v.id}: ${n.target.join(' ')}`))).toEqual([]);
    }
  });
}
