'use client';

import { useState, type ReactNode } from 'react';

/** A bar with a close button. It stays closed until the page is loaded again. */
export function Dismissible({ className, label, children }: { className: string; label: string; children: ReactNode }) {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return (
    <div className={className} role="region" aria-label={label}>
      {children}
      <button className="vp-dlx" onClick={() => setOpen(false)} aria-label="Hide this bar">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </div>
  );
}
