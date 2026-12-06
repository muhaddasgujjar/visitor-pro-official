import { render, screen } from '@testing-library/react-native';
import fs from 'fs';
import path from 'path';

import { Input, Text } from '@/components/ui';

import { compactFontScale, maxFontScale } from '../index';

/** Milestone 8 accessibility pass: text follows the phone's text size, up to a cap that keeps layouts usable. */
function sources(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== '__tests__') sources(full, out);
    } else if (entry.name.endsWith('.tsx')) out.push(full);
  }
  return out;
}
const ROOT = path.resolve(__dirname, '../../..');
const all = [...sources(path.join(ROOT, 'src')), ...sources(path.join(ROOT, 'app'))];
const rel = (f: string) => path.relative(ROOT, f).split(path.sep).join('/');

describe('text scaling', () => {
  it('app text and fields scale with the system size, up to 2x', async () => {
    expect(maxFontScale).toBe(2);
    await render(
      <>
        <Text testID="t">Hello</Text>
        <Input label="Name" testID="i" />
      </>,
    );
    expect(screen.getByTestId('t').props.maxFontSizeMultiplier).toBe(2);
    expect(screen.getByTestId('t').props.allowFontScaling).not.toBe(false);
    expect(screen.getByTestId('i').props.maxFontSizeMultiplier).toBe(2);
  });

  it('every screen uses the scaling Text and Input, not the raw React Native ones', () => {
    const raw = all.filter((f) => !rel(f).startsWith('src/components/ui/') && /import \{[^}]*\b(Text|TextInput)\b[^}]*\} from 'react-native'/.test(fs.readFileSync(f, 'utf8')));
    expect(raw.map(rel)).toEqual([]);
  });

  it('only avatar initials opt out of scaling, and only fixed-size chrome is capped lower', () => {
    const optOut = all.filter((f) => fs.readFileSync(f, 'utf8').includes('allowFontScaling={false}')).map(rel);
    expect(optOut).toEqual(['src/components/ui/Avatar.tsx']);
    const capped = all.filter((f) => fs.readFileSync(f, 'utf8').includes('maxFontSizeMultiplier={compactFontScale}')).map(rel).sort();
    expect(capped).toEqual(['src/components/ui/BottomTabs.tsx', 'src/features/reports/ReportsScreen.tsx']);
    expect(compactFontScale).toBeGreaterThanOrEqual(1.3);
  });
});
