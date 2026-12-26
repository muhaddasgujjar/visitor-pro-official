'use client';

import { useState } from 'react';

import type { VisitSummary } from '@/api/schema';

import { Card, cx } from '~/components/ui';
import { t } from '~/i18n';

const R = 52;
const ROUND = 2 * Math.PI * R;
/** Between two parts, in the ring's own units. */
const GAP = 3;

/**
 * Where the visitors are: on site, expected, checked out. The list beside the ring names every part and
 * its number, so nothing rests on color. Pointing at a part, or at its row, shows its number in the middle.
 */
export function StatusRing({ summary }: { summary: VisitSummary }) {
  const [active, setActive] = useState<number | null>(null);
  const parts = [
    { label: t('ring.onSite'), n: summary.onSite, color: 'var(--color-on-site)' },
    { label: t('ring.expected'), n: summary.expected, color: 'var(--color-expected)' },
    { label: t('ring.left'), n: summary.leftToday, color: 'var(--color-checked-out)' },
  ];
  const total = parts.reduce((sum, p) => sum + p.n, 0);
  const shown = parts.filter((p) => p.n > 0).length;
  const before = (i: number) => parts.slice(0, i).reduce((sum, p) => sum + p.n, 0);
  const middle = active === null ? { n: total, label: t('ring.total') } : parts[active]!;
  return (
    <Card className="flex flex-col p-5">
      <h2 className="text-lg font-bold">{t('ring.title')}</h2>
      <p className="text-[13px] font-semibold text-muted">{t('ring.subtitle')}</p>
      <div className="relative mx-auto my-5 h-44 w-44">
        <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden>
          <circle cx="60" cy="60" r={R} fill="none" stroke="var(--color-surface-tint)" strokeWidth="14" />
          {total > 0 &&
            parts.map((p, i) => {
              const length = (p.n / total) * ROUND;
              const gap = shown > 1 ? GAP : 0;
              return p.n === 0 ? null : (
                <circle
                  key={p.label}
                  cx="60"
                  cy="60"
                  r={R}
                  fill="none"
                  stroke={p.color}
                  strokeWidth={active === i ? 16 : 14}
                  strokeDasharray={`${Math.max(1, length - gap)} ${ROUND}`}
                  strokeDashoffset={-((before(i) / total) * ROUND + gap / 2)}
                  onPointerEnter={() => setActive(i)}
                  onPointerLeave={() => setActive(null)}
                />
              );
            })}
        </svg>
        <div aria-hidden className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[32px] font-bold leading-none tracking-[-0.03em] tabular-nums">{middle.n}</span>
          <span className="mt-1 text-[13px] font-semibold text-muted">{middle.label}</span>
        </div>
      </div>
      <dl className="mt-auto flex flex-col">
        {parts.map((p, i) => (
          <div key={p.label} onPointerEnter={() => setActive(i)} onPointerLeave={() => setActive(null)} className={cx('flex items-center gap-2.5 rounded-[10px] px-2 py-2 text-sm font-semibold', active === i && 'bg-row')}>
            <span aria-hidden className="h-3 w-3 flex-none rounded-[4px]" style={{ background: p.color }} />
            <dt className="text-ink-soft">{p.label}</dt>
            <dd className="ml-auto font-bold tabular-nums">{p.n}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
