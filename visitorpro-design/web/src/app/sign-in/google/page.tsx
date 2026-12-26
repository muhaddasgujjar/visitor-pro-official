'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { friendlyMessage, isApiError } from '@/api/errors';

import { AuthFrame } from '~/components/auth-frame';
import { useSession, useSessionApi } from '~/components/providers';
import { Loading, buttonClass } from '~/components/ui';
import { t } from '~/i18n';
import { takeNext } from '~/lib/redirect';

type Outcome = { kind: 'connected' } | { kind: 'failed'; message: string };

/** Google sends people back here with the ID token after the #, which browsers never send to a server. */
export default function GoogleCallbackPage() {
  const session = useSessionApi();
  const status = useSession((s) => s.status);
  const router = useRouter();
  const started = useRef(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  useEffect(() => {
    // Wait for the page's own session check: connecting needs it, and only one may write the cookie.
    if (status === 'loading' || started.current) return;
    started.current = true;
    const answer = new URLSearchParams(window.location.hash.slice(1));
    window.history.replaceState(null, '', window.location.pathname);
    const idToken = answer.get('id_token');
    const state = answer.get('state');
    const finish = async () => {
      if (!idToken || !state) return setOutcome({ kind: 'failed', message: t(answer.get('error') === 'access_denied' ? 'google.cancelled' : 'google.failed') });
      try {
        if ((await session.finishGoogle(idToken, state)) === 'connected') setOutcome({ kind: 'connected' });
        else router.replace(takeNext());
      } catch (e) {
        setOutcome({ kind: 'failed', message: isApiError(e) && (e.code as string) === 'account_exists' ? t('google.accountExists') : friendlyMessage(e) });
      }
    };
    void finish();
  }, [status, session, router]);

  if (!outcome) return <Loading className="min-h-screen" label={t('google.working')} />;
  const signedIn = status === 'signedIn';
  return (
    <AuthFrame title={t(outcome.kind === 'connected' ? 'google.connectedTitle' : 'google.failedTitle')} subtitle={outcome.kind === 'connected' ? t('google.connected') : outcome.message}>
      <Link href={signedIn ? '/' : '/sign-in'} className={buttonClass('primary', 'w-full')}>
        {t(signedIn ? 'google.toDashboard' : 'forgot.back')}
      </Link>
    </AuthFrame>
  );
}
