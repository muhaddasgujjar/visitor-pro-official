import { create } from 'zustand';

/**
 * A link opened while the session is being restored (or before sign-in) is kept here, and the
 * index route sends the user to it once they are allowed in. Passes and notifications rely on this.
 */
type DeepLinkState = { pendingHref: string | null };
export const useDeepLinkStore = create<DeepLinkState>(() => ({ pendingHref: null }));

export function setPendingHref(href: string | null): void {
  useDeepLinkStore.setState({ pendingHref: href });
}

/** Who may open a path. Signed-out paths are the auth screens; org paths need an active organization. */
export type LinkAccess = 'public' | 'signedOut' | 'signedIn' | 'org';

const signedOutPaths = ['/welcome', '/login', '/signup', '/forgot-password', '/reset-password'];
const signedInPaths = ['/onboarding', '/org-new', '/join', '/change-password'];
const publicPaths = ['/gallery'];

export function accessFor(href: string): LinkAccess {
  const path = href.split(/[?#]/)[0] || '/';
  const matches = (list: string[]) => list.some((p) => path === p || path.startsWith(`${p}/`));
  if (matches(publicPaths)) return 'public';
  if (matches(signedOutPaths)) return 'signedOut';
  if (matches(signedInPaths)) return 'signedIn';
  return 'org';
}

/** True for links worth keeping: anything but the app root. */
export function isDeepLink(href: string): boolean {
  const path = href.split(/[?#]/)[0] ?? '';
  return path !== '' && path !== '/';
}

type SessionView = { signedIn: boolean; hasOrg: boolean };

/** Whether the user can open the link now. */
export function canOpen(href: string, s: SessionView): boolean {
  switch (accessFor(href)) {
    case 'public':
      return true;
    case 'signedOut':
      return !s.signedIn;
    case 'signedIn':
      return s.signedIn;
    case 'org':
      return s.signedIn && s.hasOrg;
  }
}

/** A link that can never apply to this user any more (e.g. the log-in screen once signed in). */
export function isStale(href: string, s: SessionView): boolean {
  return accessFor(href) === 'signedOut' && s.signedIn;
}
