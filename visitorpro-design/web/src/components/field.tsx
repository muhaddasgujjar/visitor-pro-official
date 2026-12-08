import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';

const INPUT =
  'min-h-touch w-full rounded-[14px] border border-border-strong bg-surface px-4 text-[15px] font-semibold text-ink outline-none placeholder:text-muted-light focus:border-primary aria-[invalid=true]:border-danger';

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
