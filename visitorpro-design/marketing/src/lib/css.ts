import type { CSSProperties } from 'react';

/** Inline styles that also set CSS custom properties, which React's own type does not allow. */
export const css = (style: CSSProperties & Record<`--${string}`, string | number>): CSSProperties => style;
