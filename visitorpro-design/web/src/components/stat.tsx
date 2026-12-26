import type { ReactNode } from 'react';

import { cx } from './ui';

/** The color of a card's icon; `alert` also colors the number: something waits for a person. */
export type StatTone = 'plain' | 'onSite' | 'expected' | 'left' | 'alert';

const ICON: Record<StatTone, string> = {
  plain: 'bg-row text-ink-soft',
  onSite: 'bg-primary-soft text-on-site',
  expected: 'bg-warning-soft text-warning',
  left: 'bg-[#dcf4f2] text-[#0b6e6b]',
  alert: 'bg-danger-soft text-danger',
};

export function Stat({ label, value, note, icon, tone = 'plain' }: { label: string; value: number; note: ReactNode; icon?: ReactNode; tone?: StatTone }) {
  return (
    <section className="flex flex-col rounded-panel bg-surface p-4 shadow-panel sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold text-ink-soft">{label}</p>
        {icon && (
          <span aria-hidden className={cx('flex h-10 w-10 flex-none items-center justify-center rounded-control max-sm:hidden', ICON[tone])}>
            {icon}
          </span>
        )}
      </div>
      <p className={cx('mt-2 text-[34px] font-bold leading-none tracking-[-0.03em] tabular-nums', tone === 'alert' && 'text-danger')}>{value}</p>
      <p className="mt-3 text-[13px] font-semibold text-muted">{note}</p>
    </section>
  );
}
