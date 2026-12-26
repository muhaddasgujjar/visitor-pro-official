'use client';

import { useSyncExternalStore } from 'react';

const ROOT_ID = 'vp-root';
const DARK = 'vp-theme-dark';
const KEY = 'vp-theme';

const subscribe = (onChange: () => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.getElementById(ROOT_ID)!, { attributeFilter: ['class'] });
  return () => observer.disconnect();
};
const isDark = () => document.getElementById(ROOT_ID)!.classList.contains(DARK);

/** Switches between light and dark. The class sits on the page root and is restored by ThemeScript. */
export function ThemeToggle() {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);
  const label = dark ? 'Switch to the light theme' : 'Switch to the dark theme';

  const toggle = () => {
    document.getElementById(ROOT_ID)!.classList.toggle(DARK, !dark);
    try {
      localStorage.setItem(KEY, dark ? 'light' : 'dark');
    } catch {
      // Storage can be blocked. The choice then lasts until the page is closed.
    }
  };

  return (
    <button className="vp-toggle" onClick={toggle} aria-pressed={dark} aria-label={label} title={label}>
      <span className="vp-knob">
        <svg className="vp-sun" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
        <svg className="vp-moon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      </span>
    </button>
  );
}
