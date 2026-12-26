'use client';

import { useSyncExternalStore } from 'react';

/**
 * The sidebar of wide windows: icons only, open while the mouse or the keyboard is on it, or kept open
 * (remembered in this browser). It lives outside React because every page draws its own shell: the bar
 * must not close and open again when a click on it changes the page.
 */
export type Rail = { pinned: boolean; over: boolean };

const KEY = 'vp-sidebar-open';
const CLOSED: Rail = { pinned: false, over: false };
let state: Rail | null = null;
const listeners = new Set<() => void>();

function read(): Rail {
  if (!state) {
    let pinned = false;
    try {
      pinned = localStorage.getItem(KEY) === '1';
    } catch {
      // Storage can be blocked: the choice then lasts as long as the page.
    }
    state = { pinned, over: false };
  }
  return state;
}

function set(next: Partial<Rail>) {
  state = { ...read(), ...next };
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

let timer: ReturnType<typeof setTimeout> | undefined;

/** A short wait each way, so crossing the bar does not make it flicker. */
export function hoverRail(over: boolean) {
  clearTimeout(timer);
  timer = setTimeout(() => set({ over }), over ? 90 : 220);
}

export function pinRail(pinned: boolean) {
  clearTimeout(timer);
  try {
    localStorage.setItem(KEY, pinned ? '1' : '0');
  } catch {
    // See read().
  }
  set({ pinned, over: false });
}

export const useRail = () => useSyncExternalStore(subscribe, read, () => CLOSED);
