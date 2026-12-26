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
  return <section className={cx('rounded-panel border border-border bg-surface shadow-panel', className)}>{children}</section>;
}

type ButtonVariant = 'primary' | 'soft' | 'ghost';

/** The look of a button, for links that act like one. */
export function buttonClass(variant: ButtonVariant = 'primary', className?: string): string {
  return cx(
    'inline-flex min-h-touch items-center justify-center gap-2 whitespace-nowrap rounded-button px-[18px] text-[15px] font-bold transition active:translate-y-px disabled:cursor-not-allowed disabled:opacity-55 disabled:active:translate-y-0',
    variant === 'primary' && 'bg-primary text-white shadow-primary hover:bg-primary-dark',
    variant === 'soft' && 'border border-border-strong bg-surface text-ink shadow-raised hover:border-[#b9c5e2] hover:bg-row',
    variant === 'ghost' && 'text-ink-soft hover:bg-surface-tint hover:text-ink',
    className,
  );
}

export function Button({ variant = 'primary', type = 'button', className, ...rest }: ComponentProps<'button'> & { variant?: ButtonVariant }) {
  return <button {...rest} type={type} className={buttonClass(variant, className)} />;
}

export type Tone = 'success' | 'primary' | 'muted' | 'danger' | 'warning';

const TONE: Record<Tone, string> = {
  success: 'bg-success-soft text-success',
  primary: 'bg-primary-soft text-primary-dark',
  muted: 'bg-surface-tint text-muted',
  danger: 'bg-danger-soft text-danger',
  warning: 'bg-warning-soft text-warning',
};

/** A small coloured label that always carries its word (never colour alone). */
export function Tag({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-chip py-1 pl-2 pr-2.5 text-xs font-bold', TONE[tone])}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {children}
    </span>
  );
}

const STATUS_TONE: Record<VisitStatus, Tone> = { on_site: 'success', expected: 'primary', left: 'muted', overstay: 'danger', declined: 'warning' };

export function StatusChip({ status }: { status: VisitStatus }) {
  return <Tag tone={STATUS_TONE[status]}>{t(`status.${status}`)}</Tag>;
}

const AVATAR_TINTS = ['bg-primary-soft', 'bg-success-soft', 'bg-warning-soft', 'bg-purple-soft', 'bg-surface-tint'];

/** Initials on a tint that stays the same for the same name. */
export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  const tint = [...name].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % AVATAR_TINTS.length;
  return (
    <span
      aria-hidden
      className={cx('flex flex-none items-center justify-center rounded-full font-bold text-ink ring-1 ring-inset ring-ink/5', AVATAR_TINTS[tint])}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.35) }}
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
  return (
    <div className="flex flex-col items-center gap-3 px-8 py-12 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-border bg-row text-muted-light" aria-hidden>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 13.5 6.5 5h11L20 13.5V19H4z" />
          <path d="M4 13.5h4.5l1.2 2.5h4.6l1.2-2.5H20" />
        </svg>
      </span>
      <p className="text-sm font-semibold text-muted">{children}</p>
    </div>
  );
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
          className={cx('min-h-10 rounded-chip border px-4 text-sm font-bold transition', value === f ? 'border-ink bg-ink text-white' : 'border-border-strong bg-surface text-ink-soft hover:border-[#b9c5e2] hover:text-ink')}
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

/** An on/off switch; its label is the setting it turns on. */
export function Switch({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cx('relative h-7 w-12 flex-none rounded-full transition', on ? 'bg-primary' : 'bg-[#8b97b3]')}
    >
      <span className={cx('absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all', on ? 'left-6' : 'left-1')} aria-hidden />
    </button>
  );
}
