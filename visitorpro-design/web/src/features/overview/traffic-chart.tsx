'use client';

import { useState } from 'react';

import { cx } from '~/components/ui';
import { t } from '~/i18n';

/**
 * Check-ins per bar (one series, so no legend: the title names it). Each bar is a capsule in a faint
 * track, so quiet hours still show their place; the highest is solid blue and carries its number on a
 * flag. Every bar can be focused and shows its value on hover or focus, and the same numbers are in a
 * table for screen readers.
 */
export type TrafficBar = { label: string; count: number };

const PLOT_HEIGHT = 180;

/** An even number at or above the highest bar that halves to a whole one: 2, 4, 10, 20, 50, 100… */
export function niceTop(max: number): number {
  for (let ten = 1; ; ten *= 10) for (const n of [2, 4, 6, 8, 10]) if (n * ten >= max) return n * ten;
}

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
  /** Of the plot, in px. */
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

  const top = niceTop(max);
  return (
    <figure className="m-0">
      <div className="flex gap-3 pt-9">
        <div aria-hidden className="flex flex-none flex-col justify-between text-right text-xs font-semibold tabular-nums text-muted" style={{ height }}>
          {[top, top / 2, 0].map((n) => (
            <span key={n} className="-my-2 leading-4">
              {n}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex gap-1.5 sm:gap-2" style={{ height }}>
            {bars.map((b, i) => {
              // Never shorter than wide enough to read as a capsule.
              const h = b.count === 0 ? 0 : Math.max(16, Math.round((b.count / top) * height));
              const show = active === i;
              const flag = show || (active === null && i === peak);
              return (
                <div key={b.label} className="relative h-full min-w-0 flex-1">
                  <button
                    type="button"
                    aria-label={t(b.count === 1 ? 'traffic.bar.one' : 'traffic.bar.other', { label: b.label, n: b.count })}
                    onPointerEnter={() => setActive(i)}
                    onPointerLeave={() => setActive(null)}
                    onFocus={() => setActive(i)}
                    onBlur={() => setActive(null)}
                    className="group flex h-full w-full justify-center rounded-full"
                  >
                    <span className="flex h-full w-full max-w-11 flex-col justify-end overflow-hidden rounded-full bg-surface-tint">
                      <span
                        className={cx('block w-full rounded-full transition-[height] duration-500', i === peak || show ? 'bg-linear-to-t from-primary-dark to-[#2f7bff]' : 'bg-linear-to-t from-[#4f86f7] to-[#8ab6ff]')}
                        style={{ height: h }}
                      />
                    </span>
                  </button>
                  {flag && (
                    <span role={show ? 'tooltip' : undefined} aria-hidden={show ? undefined : true} className="chart-flag absolute left-1/2 z-10 -translate-x-1/2" style={{ bottom: h + 9 }}>
                      {b.count}
                      {show && <span> · {b.label}</span>}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex gap-1.5 sm:gap-2" aria-hidden>
            {bars.map((b) => (
              <span key={b.label} className="min-w-0 flex-1 truncate text-center text-xs font-semibold text-muted">
                {b.label}
              </span>
            ))}
          </div>
        </div>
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
