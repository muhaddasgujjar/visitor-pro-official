'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';

import { t } from '~/i18n';

import { Button } from './ui';

/**
 * A side panel (modal dialog). Focus moves to its close button and goes back to whatever opened it;
 * Escape and a click on the backdrop close it.
 */
export function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const opener = useRef<Element | null>(null);
  // Parents pass a new function each render (polling re-renders often): keep the latest in a ref so
  // focus is only moved when the panel opens, not on every render.
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    opener.current = document.activeElement;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (opener.current instanceof HTMLElement) opener.current.focus();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-navy/40 backdrop-blur-[3px]" aria-hidden onClick={onClose} />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative flex h-full w-full max-w-[480px] animate-panel-in flex-col overflow-y-auto bg-surface p-7 shadow-2xl sm:rounded-l-[24px]"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 id={titleId} className="text-[17px] font-extrabold">
            {title}
          </h2>
          <Button ref={closeRef} variant="ghost" onClick={onClose}>
            {t('visit.close')}
          </Button>
        </div>
        {children}
      </aside>
    </div>
  );
}

/** One label and value row of a details list (inside a <dl>). */
export function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-t border-surface-tint py-2.5 text-sm">
      <dt className="font-bold text-muted">{label}</dt>
      <dd className="text-right font-semibold text-ink">{children}</dd>
    </div>
  );
}
