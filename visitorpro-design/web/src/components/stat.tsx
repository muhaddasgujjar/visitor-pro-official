import type { ReactNode } from 'react';

import { Card, cx } from './ui';

type StatProps = {
  label: string;
  value: number;
  note: ReactNode;
  icon?: ReactNode;
  /** `feature`: the one number the page is about. `alert`: something waits for a person. */
  tone?: 'plain' | 'feature' | 'alert';
  /** Part of a whole, from 0 to 1, as a bar under the number. The note says it in words. */
  share?: number;
};

export function Stat({ label, value, note, icon, tone = 'plain', share }: StatProps) {
  const feature = tone === 'feature';
  return (
    <Card className={cx('relative flex min-h-[156px] flex-col p-4 sm:min-h-[164px] sm:p-5', feature && 'navy-surface! border-transparent')}>
      <div className="flex items-start justify-between gap-3">
        <p className={cx('text-sm font-bold', feature ? 'text-white/80' : 'text-ink-soft')}>{label}</p>
        {icon && (
          <span
            aria-hidden
            className={cx(
              'flex h-9 w-9 flex-none items-center justify-center rounded-control',
              feature ? 'bg-white/10 text-white' : tone === 'alert' ? 'bg-danger-soft text-danger' : 'bg-primary-soft text-primary-dark',
            )}
          >
            {icon}
          </span>
        )}
      </div>
      <p className={cx('mt-auto text-[44px] font-bold leading-none tracking-[-0.045em] tabular-nums', tone === 'alert' && 'text-danger')}>{value}</p>
      {share !== undefined && (
        <span aria-hidden className="mt-3 block h-1.5 overflow-hidden rounded-full bg-white/15">
          <span className="block h-full rounded-full bg-success-bright" style={{ width: `${Math.min(100, Math.round(share * 100))}%` }} />
        </span>
      )}
      <p className={cx('mt-2.5 text-[13px] font-semibold', feature ? 'text-white/75' : 'text-muted')}>{note}</p>
    </Card>
  );
}
