'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';

import { t } from '~/i18n';
import { canUseConsole } from '~/lib/access';

import { AuthFrame } from './auth-frame';
import { useSession, useSessionApi } from './providers';
import { Button, Loading } from './ui';

/**
 * Signed-in pages: sends a signed-out visitor to sign-in (coming back here after), and keeps guards
 * and people without an organization out with a page that says what to do instead.
 */
export function ConsoleGate({ children }: { children: ReactNode }) {
  const session = useSessionApi();
  const status = useSession((s) => s.status);
  const orgs = useSession((s) => s.orgs);
  const orgId = useSession((s) => s.orgId);
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    if (status === 'signedOut') router.replace(path === '/' ? '/sign-in' : `/sign-in?next=${encodeURIComponent(path)}`);
  }, [status, path, router]);

  if (status !== 'signedIn') return <Loading className="min-h-screen" />;

  const active = orgs.find((o) => o.id === orgId);
  if (!active) {
    return (
      <AuthFrame title={t('noOrg.title')} subtitle={t('noOrg.body')}>
        <Button variant="soft" className="w-full" onClick={() => void session.signOut()}>
          {t('header.signOut')}
        </Button>
      </AuthFrame>
    );
  }
  if (!canUseConsole(active.role)) {
    const others = orgs.filter((o) => canUseConsole(o.role));
    return (
      <AuthFrame title={t('noConsole.title')} subtitle={t('noConsole.body', { org: active.name })}>
        {others.length > 0 && (
          <div className="mb-4">
            <p className="mb-2 text-sm font-bold text-ink-soft">{t('noConsole.switch')}</p>
            {others.map((o) => (
              <Button key={o.id} variant="soft" className="mb-2 w-full" onClick={() => session.selectOrg(o.id)}>
                {o.name}
              </Button>
            ))}
          </div>
        )}
        <Button variant="ghost" className="w-full" onClick={() => void session.signOut()}>
          {t('header.signOut')}
        </Button>
      </AuthFrame>
    );
  }
  return <>{children}</>;
}
