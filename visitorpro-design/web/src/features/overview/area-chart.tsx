'use client';

import { useState } from 'react';

import { t } from '~/i18n';

import type { TrafficBar } from './traffic-chart';

const W = 100;
const H = 100;
/** Room above the highest point, for its flag. */
const TOP = 26;

/** One series over a few days as a filled line. The highest day carries a flag; pointing at a day moves it there. */
export function AreaChart({ points, caption, column }: { points: TrafficBar[]; caption: string; column: string }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, ...points.map((p) => p.count));
  const at = points.map((p, i) => ({ x: ((i + 0.5) / points.length) * W, y: H - 12 - (p.count / max) * (H - TOP - 12) }));
  const first = at[0];
  const last = at[at.length - 1];
  if (!first || !last) return null;
  // Control points level with the ends of each step: the line never dips below or rises above the data.
  const line = at.slice(1).reduce((d, p, i) => {
    const prev = at[i]!;
    const mid = (prev.x + p.x) / 2;
    return `${d} C${mid},${prev.y} ${mid},${p.y} ${p.x},${p.y}`;
  }, `M0,${first.y} L${first.x},${first.y}`) + ` L${W},${last.y}`;
  const shown = active ?? points.findIndex((p) => p.count === Math.max(...points.map((q) => q.count)));
  const mark = at[shown]!;
  return (
    <figure className="m-0 flex flex-1 flex-col">
      <div className="relative min-h-44 flex-1" onPointerLeave={() => setActive(null)} aria-hidden>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
          <defs>
            <linearGradient id="area-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--color-primary)" stopOpacity="0.55" />
              <stop offset="1" stopColor="var(--color-primary)" stopOpacity="0.06" />
            </linearGradient>
          </defs>
          <path d={`${line} L${W},${H} L0,${H} Z`} fill="url(#area-fill)" />
          <path d={line} fill="none" stroke="var(--color-primary)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
          <line x1={mark.x} x2={mark.x} y1={mark.y} y2={H} stroke="var(--color-primary)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-primary shadow-raised" style={{ left: `${mark.x}%`, top: `${mark.y}%` }} />
        <span className="chart-flag absolute -translate-x-1/2 -translate-y-[calc(100%+14px)]" style={{ left: `${mark.x}%`, top: `${mark.y}%` }}>
          {points[shown]!.count}
        </span>
        <div className="absolute inset-0 flex">
          {points.map((p, i) => (
            <span key={p.label} className="flex-1" onPointerEnter={() => setActive(i)} />
          ))}
        </div>
      </div>
      <div className="mt-2 flex" aria-hidden>
        {points.map((p) => (
          <span key={p.label} className="flex-1 truncate text-center text-[11px] font-semibold text-muted">
            {p.label}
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
          {points.map((p) => (
            <tr key={p.label}>
              <td>{p.label}</td>
              <td>{p.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
