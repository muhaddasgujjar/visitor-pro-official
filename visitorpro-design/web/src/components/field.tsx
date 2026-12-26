'use client';

import { useId, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';

import { t } from '~/i18n';

const INPUT =
  'control min-h-touch w-full px-3.5 text-[15px]';

type Extra = { label: string; hint?: string; error?: string | null };

function Frame({ id, label, hint, error, children }: Extra & { id: string; children: ReactNode }) {
  return (
    <div className="mb-4">
      <label htmlFor={id} className="mb-1.5 block text-sm font-bold text-ink-soft">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-msg`} className="mt-1 text-xs font-bold text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-msg`} className="mt-1 text-xs font-semibold text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function Field({ label, hint, error, ...rest }: InputHTMLAttributes<HTMLInputElement> & Extra) {
  const id = useId();
  return (
    <Frame id={id} label={label} hint={hint} error={error}>
      <input id={id} aria-invalid={error ? true : undefined} aria-describedby={error || hint ? `${id}-msg` : undefined} {...rest} className={INPUT} />
    </Frame>
  );
}

export function SelectField({ label, hint, error, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & Extra) {
  const id = useId();
  return (
    <Frame id={id} label={label} hint={hint} error={error}>
      <select id={id} aria-invalid={error ? true : undefined} aria-describedby={error || hint ? `${id}-msg` : undefined} {...rest} className={INPUT}>
        {children}
      </select>
    </Frame>
  );
}

/** A password, with a button to look at it and a word when Caps Lock is on. */
export function PasswordField({ label, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: string }) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const [caps, setCaps] = useState(false);
  return (
    <Frame id={id} label={label} hint={caps ? t('signIn.capsLock') : undefined}>
      <div className="relative">
        <input id={id} {...rest} type={shown ? 'text' : 'password'} aria-describedby={caps ? `${id}-msg` : undefined} onKeyUp={(e) => setCaps(e.getModifierState('CapsLock'))} className={`${INPUT} pr-12`} />
        <button type="button" aria-label={t(shown ? 'signIn.hidePassword' : 'signIn.showPassword')} onClick={() => setShown(!shown)} className="absolute top-0 right-0 flex h-full w-12 items-center justify-center rounded-control text-muted hover:text-ink">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z" />
            <circle cx="12" cy="12" r="3" />
            {shown && <path d="M4 20 20 4" />}
          </svg>
        </button>
      </div>
    </Frame>
  );
}
