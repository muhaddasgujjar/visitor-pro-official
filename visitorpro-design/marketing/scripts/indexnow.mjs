// Tells IndexNow engines (Bing, Yandex, Seznam, Naver; not Google) that pages changed. Run it after a deploy:
//   node scripts/indexnow.mjs https://visitorpro.halyxtechnologies.com
// It reads the live sitemap and key, so it can only announce pages that are really there.
const site = process.argv[2];
if (!site) throw new Error('Usage: node scripts/indexnow.mjs <site address>');

const text = async (path) => {
  const res = await fetch(new URL(path, site));
  if (!res.ok) throw new Error(`${path}: ${res.status}${path === '/indexnow.txt' ? ' (build the site with INDEXNOW_KEY)' : ''}`);
  return res.text();
};
const key = (await text('/indexnow.txt')).trim();
const urlList = [...(await text('/sitemap.xml')).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: new URL(site).host, key, keyLocation: new URL('/indexnow.txt', site).href, urlList }),
});
console.log(res.status, res.statusText, `${urlList.length} pages`);
if (!res.ok) process.exit(1);
