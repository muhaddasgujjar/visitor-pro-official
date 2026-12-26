import type { ReactNode } from 'react';

import { cx } from './ui';

/** `feature`: the one number the page is about. `alert`: something waits for a person. */
export type StatTone = 'plain' | 'feature' | 'alert';

const ICON: Record<StatTone, string> = {
  plain: 'bg-primary-soft text-primary',
  feature: 'bg-white text-primary',
  alert: 'bg-danger-soft text-danger',
};

export function Stat({ label, value, note, icon, tone = 'plain' }: { label: string; value: number; note: ReactNode; icon?: ReactNode; tone?: StatTone }) {
  const feature = tone === 'feature';
  return (
    <section className={cx('flex flex-col rounded-panel p-4 shadow-panel sm:p-5', feature ? 'brand-surface' : 'bg-surface')}>
      <div className="flex items-start justify-between gap-2">
        <p className={cx('text-[15px] font-bold', feature ? 'text-white' : 'text-ink')}>{label}</p>
        {icon && (
          <span aria-hidden className={cx('flex h-10 w-10 flex-none items-center justify-center rounded-control max-sm:hidden', ICON[tone])}>
            {icon}
          </span>
        )}
      </div>
      <p className={cx('mt-1 text-[34px] font-bold leading-none tracking-[-0.03em] tabular-nums', tone === 'alert' && 'text-danger')}>{value}</p>
      <p className={cx('mt-2.5 text-[13px] font-semibold', feature ? 'text-white' : 'text-muted')}>{note}</p>
    </section>
  );
}
