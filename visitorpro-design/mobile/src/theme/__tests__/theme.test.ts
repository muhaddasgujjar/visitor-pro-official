/// <reference types="node" />
import fs from 'fs';
import path from 'path';

import { colors, fontFamily, orgTypeColors, radius, touchTarget, typography } from '..';
import tokens from '../tokens.json';

describe('theme', () => {
  const source = path.resolve(__dirname, '../../../../tokens/tokens.json');

  (fs.existsSync(source) ? it : it.skip)('keeps src/theme/tokens.json identical to /tokens/tokens.json', () => {
    expect(tokens).toEqual(JSON.parse(fs.readFileSync(source, 'utf8')));
  });

  it('exposes the token colours, radii and org colours unchanged', () => {
    for (const [k, v] of Object.entries(tokens.color)) expect(colors[k as keyof typeof colors]).toBe(v);
    expect(radius.card).toBe(tokens.radius.card);
    expect(radius.sheet).toBe(28);
    expect(orgTypeColors).toEqual(tokens.orgTypeColors);
  });

  it('keeps touch targets at 44 points or more', () => {
    expect(touchTarget).toBeGreaterThanOrEqual(44);
  });

  it('only uses the four Plus Jakarta Sans weights from the tokens', () => {
    expect(Object.values(fontFamily)).toEqual([
      'PlusJakartaSans_500Medium',
      'PlusJakartaSans_600SemiBold',
      'PlusJakartaSans_700Bold',
      'PlusJakartaSans_800ExtraBold',
    ]);
    for (const v of Object.values(typography)) expect(fontFamily[v.weight]).toBeDefined();
  });
});
