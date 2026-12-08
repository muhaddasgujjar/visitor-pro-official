'use client';

import type { ComponentProps, ReactNode } from 'react';

import { friendlyMessage } from '@/api/errors';
import type { VisitStatus } from '@/api/schema';

import { t } from '~/i18n';
import { initials } from '~/lib/format';

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx('rounded-[22px] border border-border bg-surface', className)}>{children}</section>;
}

export function Button({ variant = 'primary', type = 'button', className, ...rest }: ComponentProps<'button'> & { variant?: 'primary' | 'soft' | 'ghost' }) {
  return (
    <button
      {...rest}
      type={type}
      className={cx(
        'inline-flex min-h-touch items-center justify-center gap-2 rounded-button px-5 text-[15px] font-bold transition disabled:cursor-not-allowed disabled:opacity-60',
        variant === 'primary' && 'bg-primary text-white shadow-[0_8px_18px_rgba(36,86,232,.26)] hover:bg-primary-dark',
        variant === 'soft' && 'bg-primary-soft text-primary-dark hover:bg-[#d9e3ff]',
        variant === 'ghost' && 'text-ink-soft hover:bg-surface-tint',
        className,
      )}
    />
  );
}

const STATUS_STYLE: Record<VisitStatus, string> = {
  on_site: 'bg-success-soft text-success',
  expected: 'bg-primary-soft text-primary-dark',
  left: 'bg-surface-tint text-muted',
  overstay: 'bg-danger-soft text-danger',
  declined: 'bg-warning-soft text-warning',
};

/** Status is never colour alone: the chip always carries its word. */
export function StatusChip({ status }: { status: VisitStatus }) {
  return <span className={cx('whitespace-nowrap rounded-chip px-[11px] py-[5px] text-xs font-extrabold', STATUS_STYLE[status])}>{t(`status.${status}`)}</span>;
}

export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  return (
    <span
      aria-hidden
      className="flex flex-none items-center justify-center rounded-full bg-primary-soft text-[13px] font-extrabold text-ink"
      style={{ width: size, height: size }}
    >
      {initials(name)}
    </span>
  );
}

export function Loading({ label = t('state.loading'), className }: { label?: string; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={cx('flex items-center justify-center gap-3 p-8 text-sm font-semibold text-muted', className)}>
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" aria-hidden />
      {label}
    </div>
  );
}

export function ErrorState({ error, onRetry, className }: { error: unknown; onRetry?: () => void; className?: string }) {
  return (
    <div role="alert" className={cx('flex flex-col items-center gap-3 p-8 text-center', className)}>
      <p className="font-bold text-ink">{t('state.error')}</p>
      <p className="text-sm text-muted">{friendlyMessage(error)}</p>
      {onRetry && (
        <Button variant="soft" onClick={onRetry}>
          {t('state.retry')}
        </Button>
      )}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="p-8 text-center text-sm font-semibold text-muted">{children}</p>;
}
