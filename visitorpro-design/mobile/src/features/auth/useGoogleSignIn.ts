import { useMutation } from '@tanstack/react-query';
import { router, type Href } from 'expo-router';

import { useToast } from '@/components/ui';
import { t, type TranslationKey } from '@/i18n';
import { canOpen, setPendingHref, useDeepLinkStore } from '@/lib/deepLink';
import { googleIdToken, type GoogleResult } from '@/lib/googleSignIn';
import { useSessionStore } from '@/store/session';

import { signInWithGoogle } from './session';

const reasons: Record<Exclude<Extract<GoogleResult, { ok: false }>['reason'], 'cancelled'>, TranslationKey> = {
  expo_go: 'google.expoGo',
  not_configured: 'google.notConfigured',
  play_services: 'google.playServices',
  failed: 'google.failed',
};

/**
 * "Continue with Google" on Welcome, Login and Register: Google's sheet, then POST /auth/google.
 * A cancelled sheet says nothing; a phone that cannot do it says why in a toast; an API error
 * (account_exists…) is the mutation's error, shown by the screen. A new account goes to onboarding
 * the same way as one made with the form (the session has no organization yet).
 */
export function useGoogleSignIn(keepSignedIn = true) {
  const toast = useToast();
  return useMutation({
    mutationFn: async () => {
      const res = await googleIdToken();
      if (!res.ok) {
        if (res.reason !== 'cancelled') toast.show(t(reasons[res.reason]), 'warning');
        return null;
      }
      return signInWithGoogle(res.idToken, keepSignedIn);
    },
    onSuccess: (created) => {
      if (created === null) return;
      const { pendingHref } = useDeepLinkStore.getState();
      const { orgId } = useSessionStore.getState();
      if (pendingHref && canOpen(pendingHref, { signedIn: true, hasOrg: orgId !== null })) {
        setPendingHref(null);
        router.replace(pendingHref as Href);
      }
    },
  });
}
