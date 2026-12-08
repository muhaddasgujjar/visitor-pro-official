import { useId, type InputHTMLAttributes } from 'react';

export function Field({ label, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const id = useId();
  return (
    <div className="mb-4">
      <label htmlFor={id} className="mb-1.5 block text-sm font-bold text-ink-soft">
        {label}
      </label>
      <input
        id={id}
        {...rest}
        className="min-h-touch w-full rounded-[14px] border border-border-strong bg-surface px-4 text-[15px] font-semibold text-ink outline-none placeholder:text-muted-light focus:border-primary"
      />
    </div>
  );
}
