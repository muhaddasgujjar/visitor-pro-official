'use client';

import { useState } from 'react';

import { t } from '~/i18n';

/**
 * Check-ins per two-hour bar (one series, so no legend: the title names it). Bars are the primary hue
 * (validated: 4.9:1 on white), at most 36px wide with a rounded, hatched body on one
 * baseline. Each bar is focusable and shows its value in a tooltip on hover or focus; the peak bar
 * carries its value on the cap, and the same numbers are in a table for screen readers.
 */
export type TrafficBar = { label: string; count: number };

const PLOT_HEIGHT = 160;

/** Overview (hours today) by default; Reports passes its own words for days and weeks. */
export function TrafficChart({
  bars,
  empty = t('traffic.empty'),
  caption = t('traffic.table'),
  column = t('traffic.col.time'),
  height = PLOT_HEIGHT,
}: {
  bars: TrafficBar[];
  empty?: string;
  caption?: string;
  column?: string;
  /** Of the tallest bar, in px. */
  height?: number;
}) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(0, ...bars.map((b) => b.count));
  const peak = max > 0 ? bars.findIndex((b) => b.count === max) : -1;

  if (max === 0) {
    return (
      <div className="relative flex h-[150px] items-center justify-center">
        <div className="absolute inset-0 flex items-end gap-2 border-b border-border" aria-hidden>
          {[22, 38, 64, 82, 58, 70, 44, 28].map((height, i) => (
            <span key={i} className="flex-1 rounded-t-[6px] bg-surface-tint" style={{ height: `${height}%` }} />
          ))}
        </div>
        <p className="relative rounded-chip border border-border bg-surface px-4 py-2 text-sm font-semibold text-muted shadow-raised">{empty}</p>
      </div>
    );
  }

  return (
    <figure className="m-0">
      <div className="relative flex items-end gap-0.5 border-b border-border-strong px-1" style={{ height: height + 24 }}>
        {bars.map((b, i) => {
          const h = Math.max(b.count === 0 ? 0 : 4, Math.round((b.count / max) * height));
          const show = active === i;
          return (
            <div key={b.label} className="relative flex h-full flex-1 flex-col items-center justify-end">
              {(i === peak || show) && (
                <span className="mb-1 text-xs font-extrabold tabular-nums text-ink" aria-hidden>
                  {b.count}
                </span>
              )}
              <button
                type="button"
                aria-label={t(b.count === 1 ? 'traffic.bar.one' : 'traffic.bar.other', { label: b.label, n: b.count })}
                onPointerEnter={() => setActive(i)}
                onPointerLeave={() => setActive(null)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className="group flex w-full justify-center outline-offset-4"
                style={{ height: Math.max(h, 12) }}
              >
                <span
                  className="mt-auto block w-full max-w-9 rounded-[10px] bg-primary hatched transition-colors group-hover:bg-primary-dark"
                  style={{ height: h }}
                />
              </button>
              {show && (
                <span role="tooltip" className="pointer-events-none absolute -top-2 z-10 -translate-y-full whitespace-nowrap rounded-[10px] bg-ink px-2.5 py-1.5 text-xs text-white shadow-lg">
                  <strong className="font-extrabold">{b.count}</strong> <span className="text-white/75">· {b.label}</span>
                </span>
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-0.5 px-1" aria-hidden>
        {bars.map((b) => (
          <span key={b.label} className="flex-1 truncate text-center text-[11px] font-bold text-muted">
            {b.label}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{column}</th>
            <th scope="col">{t('traffic.col.count')}</th>
          </tr>
        </thead>
        <tbody>
          {bars.map((b) => (
            <tr key={b.label}>
              <td>{b.label}</td>
              <td>{b.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
