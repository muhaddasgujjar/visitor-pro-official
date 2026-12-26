import type { ReactNode } from 'react';

import { cx } from './ui';

type StatProps = {
  label: string;
  value: number;
  note: ReactNode;
  icon?: ReactNode;
  /** `feature`: the one number the page is about. `alert`: something waits for a person. */
  tone?: 'plain' | 'feature' | 'alert';
  /** A tile inside a white card, instead of a card of its own. */
  inset?: boolean;
};

export function Stat({ label, value, note, icon, tone = 'plain', inset = false }: StatProps) {
  const feature = tone === 'feature';
  return (
    <section
      className={cx(
        'flex min-h-[148px] flex-col p-4 sm:min-h-[158px] sm:p-5',
        inset ? 'rounded-[20px]' : 'rounded-panel shadow-panel',
        feature ? 'brand-surface' : inset ? 'bg-row' : 'bg-surface',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className={cx('text-sm font-semibold sm:text-[15px]', feature ? 'text-white' : 'text-ink-soft')}>{label}</p>
        {icon && (
          <span
            aria-hidden
            className={cx(
              'flex h-9 w-9 flex-none items-center justify-center rounded-full',
              feature ? 'bg-white/18 text-white' : tone === 'alert' ? 'bg-danger-soft text-danger' : inset ? 'bg-surface text-ink shadow-raised' : 'bg-row text-ink',
            )}
          >
            {icon}
          </span>
        )}
      </div>
      <p className={cx('mt-auto text-[42px] font-semibold leading-none tracking-[-0.045em] tabular-nums', tone === 'alert' && 'text-danger')}>{value}</p>
      <p className={cx('mt-2.5 text-[13px] font-semibold', feature ? 'text-white' : 'text-muted')}>{note}</p>
    </section>
  );
}
