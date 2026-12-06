/// <reference types="node" />
import fs from 'fs';
import path from 'path';

const root = path.resolve(__dirname, '../../..');
const scanned = ['app', 'src/features', 'src/components'];

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === '__tests__' ? [] : files(full);
    return full.endsWith('.tsx') ? [full] : [];
  });
}

// The gallery shows design-system samples and is a developer screen.
const allowed = new Set([path.join(root, 'src/features/gallery/GalleryScreen.tsx')]);
const textProps = /\b(label|title|placeholder|hint|accessibilityLabel|accessibilityHint|body|text|description)="([^"]*[A-Za-z][^"]*)"/g;
const jsxText = />\s*([A-Za-z][^<>{}]*?)\s*</g;

describe('every user-facing string goes through i18n', () => {
  const targets = scanned.flatMap((d) => files(path.join(root, d))).filter((f) => !allowed.has(f));

  it('scans the screens', () => expect(targets.length).toBeGreaterThan(20));

  it.each(targets.map((f) => [path.relative(root, f), f]))('%s has no hard-coded text', (_name, file) => {
    const source = fs.readFileSync(file as string, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    const found = [...source.matchAll(textProps)].map((m) => m[0]);
    // JSX text between tags (ignores generics such as useState<string>() by requiring a closing tag after it).
    for (const m of source.matchAll(jsxText)) {
      const text = m[1] ?? '';
      if (/[=;()]|=>|&&/.test(text)) continue;
      if (/^\w+(\s*\|\s*\w+)*$/.test(text) && !/\s/.test(text)) {
        // A single word: only flag it if it sits inside a <Text> element.
        if (!new RegExp(`<Text[^>]*>\s*${text}\s*</Text>`).test(source)) continue;
      }
      found.push(text);
    }
    expect(found).toEqual([]);
  });
});
