/** Where to go after signing in: only a path on this site, never another origin (open redirect). */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/';
  return next;
}

const NEXT_KEY = 'vp.next';

/** Keeps where to go while the person is away at Google; taken once on the way back. */
export function keepNext(next: string) {
  window.sessionStorage.setItem(NEXT_KEY, next);
}

export function takeNext(): string {
  const next = safeNext(window.sessionStorage.getItem(NEXT_KEY));
  window.sessionStorage.removeItem(NEXT_KEY);
  return next;
}
