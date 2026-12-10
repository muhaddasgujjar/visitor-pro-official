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

/** Filter chips, one pressed at a time, each with an optional count. */
export function ChipGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  labelFor,
  counts,
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  labelFor: (v: T) => string;
  counts?: Partial<Record<T, number>>;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((f) => (
        <button
          key={f}
          type="button"
          aria-pressed={value === f}
          onClick={() => onChange(f)}
          className={cx('min-h-10 rounded-chip px-3.5 text-sm font-bold transition', value === f ? 'bg-ink text-white' : 'bg-surface-tint text-ink-soft hover:text-ink')}
        >
          {labelFor(f)}
          {counts?.[f] !== undefined && ' '}
          {counts?.[f] !== undefined && <span className={cx('ml-1.5', value === f ? 'text-white/70' : 'text-muted')}>{counts[f]}</span>}
        </button>
      ))}
    </div>
  );
}

/** Previous and next under a cursor-paged table; hidden while there is only one page. */
export function Pager({ page, hasNext, onPrev, onNext }: { page: number; hasNext: boolean; onPrev: () => void; onNext: () => void }) {
  if (page <= 1 && !hasNext) return null;
  return (
    <nav aria-label={t('visitors.page', { n: page })} className="flex items-center justify-end gap-3 border-t border-surface-tint px-5 py-3">
      <span className="mr-auto text-xs font-bold text-muted">{t('visitors.page', { n: page })}</span>
      <Button variant="ghost" disabled={page <= 1} onClick={onPrev}>
        {t('visitors.prev')}
      </Button>
      <Button variant="soft" disabled={!hasNext} onClick={onNext}>
        {t('visitors.next')}
      </Button>
    </nav>
  );
}

/** A small coloured label that always carries its word (never colour alone). */
export function Tag({ tone, children }: { tone: 'success' | 'primary' | 'muted' | 'danger' | 'warning'; children: ReactNode }) {
  const style = {
    success: 'bg-success-soft text-success',
    primary: 'bg-primary-soft text-primary-dark',
    muted: 'bg-surface-tint text-muted',
    danger: 'bg-danger-soft text-danger',
    warning: 'bg-warning-soft text-warning',
  }[tone];
  return <span className={cx('whitespace-nowrap rounded-chip px-[11px] py-[5px] text-xs font-extrabold', style)}>{children}</span>;
}

/** An on/off switch; its label is the setting it turns on. */
export function Switch({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cx('relative h-7 w-12 flex-none rounded-full transition', on ? 'bg-primary' : 'bg-border-strong')}
    >
      <span className={cx('absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all', on ? 'left-6' : 'left-1')} aria-hidden />
    </button>
  );
}
