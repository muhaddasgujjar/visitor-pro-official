import { Redirect, type Href } from 'expo-router';
import { useEffect } from 'react';

import { canOpen, isStale, setPendingHref, useDeepLinkStore } from '@/lib/deepLink';
import { useSessionStore } from '@/store/session';

/**
 * Sends the user where they belong: a pending deep link they may open, else the auth screens,
 * onboarding, or their organization's home. A link they may not open yet stays pending.
 */
export default function Index() {
  const status = useSessionStore((s) => s.status);
  const reason = useSessionStore((s) => s.signOutReason);
  const hasOrg = useSessionStore((s) => s.orgId !== null);
  const pending = useDeepLinkStore((s) => s.pendingHref);
  const view = { signedIn: status === 'signedIn', hasOrg };
  const openLink = !!pending && canOpen(pending, view);
  const dropLink = !!pending && isStale(pending, view);

  // The link is used once (or dropped when it no longer applies, like /login after signing in).
  useEffect(() => {
    if (openLink || dropLink) setPendingHref(null);
  }, [openLink, dropLink]);

  if (openLink) return <Redirect href={pending as Href} />;
  if (!view.signedIn) return <Redirect href={reason || pending ? '/login' : '/welcome'} />;
  return <Redirect href={hasOrg ? '/home' : '/onboarding'} />;
}
