'use client';

import { useEffect, useRef, useState } from 'react';

type Item = { href: string; label: string };

/** The header's links on phones and tablets, where they do not fit beside the logo. */
export function SiteMenu({ sections, consoleUrl }: { sections: Item[]; consoleUrl: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  return (
    <div ref={root} className="vp-menu">
      <button ref={button} className="vp-menu-btn" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="vp-menu-list">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
          <path d={open ? 'M6 6l12 12M18 6L6 18' : 'M4 7h16M4 12h16M4 17h16'} />
        </svg>
        Menu
      </button>
      <nav id="vp-menu-list" className="vp-menu-list" aria-label="Menu" hidden={!open}>
        {sections.map((s) => (
          <a key={s.href} href={s.href} onClick={() => setOpen(false)}>
            {s.label}
          </a>
        ))}
        <a className="vp-menu-console" href={consoleUrl}>Console sign in</a>
      </nav>
    </div>
  );
}
