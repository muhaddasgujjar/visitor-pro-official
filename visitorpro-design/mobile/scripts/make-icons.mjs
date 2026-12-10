// Renders the app icon, Android adaptive icon layers, splash icon and favicon from the logo paths in
// src/features/auth/AuthHeader.tsx (keep the two in step). Uses sharp from the web app's
// node_modules so the mobile app gains no dependency:  node scripts/make-icons.mjs
import { Buffer } from 'node:buffer';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, '../../web/package.json'));
const sharp = require('sharp');
const out = (f) => join(here, '../assets', f);

const P = {
  shield: 'M32 10c6.2 4.6 13 6.8 20 7.2v13.3c0 11.6-8 20.4-20 24.5-12-4.1-20-12.9-20-24.5V17.2c7-.4 13.8-2.6 20-7.2z',
  arch: 'M21 34v-6a11 11 0 0 1 22 0v6',
  check: 'M24.5 37.5l5.5 5.5 10-11',
};
const defs = `<defs>
  <linearGradient id="tile" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3B6BFF"/><stop offset="1" stop-color="#1238B5"/></linearGradient>
</defs>`;
const glyph = (line = '#2456E8', fill = '#FFFFFF') =>
  `<path d="${P.shield}" fill="${fill}"/>
   <path d="${P.arch}" fill="none" stroke="${line}" stroke-opacity="0.35" stroke-width="3" stroke-linecap="round"/>
   <path d="${P.check}" fill="none" stroke="${line}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>`;
const svg = (body, view = '0 0 64 64') => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}">${defs}${body}</svg>`);

// iOS / store icon: full-bleed gradient (iOS rounds the corners itself), no transparency.
const fullTile = `<rect width="64" height="64" fill="url(#tile)"/>${glyph()}`;
// Android adaptive: 108-unit canvas, glyph inside the 66-unit safe circle. Scale 64 -> ~58 centred.
const adaptive = (body) => `<g transform="translate(54 54) scale(1.0) translate(-32 -32)">${body}</g>`;

const jobs = [
  ['icon.png', 1024, svg(fullTile), { flatten: '#2456E8' }],
  ['android-icon-background.png', 512, svg(`<rect width="108" height="108" fill="url(#tile)"/>`, '0 0 108 108')],
  ['android-icon-foreground.png', 512, svg(adaptive(glyph()), '0 0 108 108')],
  ['android-icon-monochrome.png', 432, svg(adaptive(`<path d="${P.shield}" fill="#000"/>`), '0 0 108 108')],
  ['splash-icon.png', 1024, svg(`<rect x="8" y="8" width="48" height="48" rx="14" fill="url(#tile)"/><g transform="translate(8 8) scale(0.75)">${glyph()}</g>`)],
  ['favicon.png', 48, svg(`<rect width="64" height="64" rx="16" fill="url(#tile)"/>${glyph()}`)],
];

for (const [file, size, input, opts] of jobs) {
  let img = sharp(input, { density: 72 * Math.ceil(size / 64) }).resize(size, size);
  if (opts?.flatten) img = img.flatten({ background: opts.flatten });
  await img.png().toFile(out(file));
  process.stdout.write(`wrote ${file} ${size}x${size}
`);
}
