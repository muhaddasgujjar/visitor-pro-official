import fs from 'fs';
import path from 'path';

import { colors, type ColorName } from '../index';

/** Milestone 8 accessibility pass: text colours meet WCAG AA (4.5:1) on every surface they sit on. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

const TEXT: ColorName[] = ['ink', 'inkSoft', 'muted', 'primary', 'primaryDark', 'danger', 'warning', 'success', 'chipInk'];
const SURFACES: ColorName[] = ['bg', 'surface', 'surfaceTint', 'primarySoft', 'dangerSoft', 'warningSoft', 'successSoft', 'neutralSoft'];
/** Below AA as body text: allowed only for icons and graphics (3:1). */
const NOT_FOR_TEXT: ColorName[] = ['mutedLight', 'successAccent', 'successBright', 'border', 'borderStrong'];

describe('colour contrast', () => {
  it.each(TEXT)('%s text is readable on every light surface', (fg) => {
    for (const bg of SURFACES) expect({ bg, ratio: contrast(colors[fg], colors[bg]) >= 4.5 }).toEqual({ bg, ratio: true });
  });

  it('white text is readable on the filled buttons and the dark surfaces', () => {
    for (const bg of ['primary', 'primaryDark', 'danger', 'success', 'ink'] as ColorName[]) expect(contrast(colors.white, colors[bg])).toBeGreaterThanOrEqual(4.5);
  });

  it('icons and graphics in the light colours still reach 3:1', () => {
    expect(contrast(colors.mutedLight, colors.surface)).toBeGreaterThanOrEqual(3);
    expect(contrast(colors.white, colors.successAccent)).toBeGreaterThanOrEqual(3);
  });

  it('no screen uses a low-contrast colour for text', () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name !== '__tests__') walk(full);
        } else if (/\.tsx$/.test(entry.name)) {
          const source = fs.readFileSync(full, 'utf8');
          for (const name of NOT_FOR_TEXT) {
            // <Text ... color="mutedLight"> or a text colour/placeholder from the low-contrast token.
            const re = new RegExp(`(<Text[^>]*color=["{']*'?${name}\b|placeholderTextColor=\{colors\.${name}\})`);
            if (re.test(source)) offenders.push(`${path.relative(process.cwd(), full)}: ${name}`);
          }
        }
      }
    };
    walk(path.resolve(__dirname, '../..'));
    walk(path.resolve(__dirname, '../../../app'));
    expect(offenders).toEqual([]);
  });
});
