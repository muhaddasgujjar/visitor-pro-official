'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState, type FormEvent } from 'react';

import { friendlyMessage, isApiError } from '@/api/errors';

import { AuthFrame, CredentialGuide, type Credential } from '~/components/auth-frame';
import { Field, PasswordField } from '~/components/field';
import { GoogleButton } from '~/components/google-button';
import { useSession, useSessionApi } from '~/components/providers';
import { Button, Loading, buttonClass } from '~/components/ui';
import { t } from '~/i18n';
import { googleClientId } from '~/lib/google';
import { keepNext, safeNext } from '~/lib/redirect';

function SignInForm({ onActive }: { onActive: (field: Credential | null) => void }) {
  const session = useSessionApi();
  const status = useSession((s) => s.status);
  const ended = useSession((s) => s.endedBecause);
  const router = useRouter();
  const next = safeNext(useSearchParams().get('next'));
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (status === 'signedIn') router.replace(next);
  }, [status, next, router]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!username.trim() || !password) return setError(t('signIn.required'));
    setBusy(true);
    setError(null);
    try {
      await session.signIn(username.trim(), password);
    } catch (err) {
      // Here "unauthorized" means the details were wrong, not that a session ended.
      setError(isApiError(err) && err.code === 'unauthorized' ? t('signIn.wrong') : friendlyMessage(err));
      setBusy(false);
    }
  }

  if (status !== 'signedOut') return <Loading />;
  const notice = ended ? (ended === 'member_disabled' ? t('signIn.ended.member_disabled') : t('signIn.ended.other')) : null;
  return (
    <form onSubmit={submit} noValidate>
      {notice && !error && <p className="mb-4 rounded-control bg-warning-soft p-3 text-sm font-semibold text-warning">{notice}</p>}
      <Field label={t('signIn.username')} hint={t('signIn.usernameHint')} onFocus={() => onActive('username')} name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} />
      <PasswordField label={t('signIn.password')} onFocus={() => onActive('password')} name="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      <p className="-mt-2 mb-2 text-right text-sm">
        {/* The reset needs to know whose password: the username (or email) typed above. */}
        <button
          type="button"
          className="min-h-touch font-bold text-primary hover:underline"
          onClick={() => {
            const typed = username.trim();
            if (!typed) return setError(t('signIn.forgotNeedsUsername'));
            router.push(`/forgot-password?username=${encodeURIComponent(typed)}`);
          }}
        >
          {t('signIn.forgot')}
        </button>
      </p>
      {error && (
        <p role="alert" className="mb-4 rounded-control bg-danger-soft p-3 text-sm font-semibold text-danger">
          {error}
        </p>
      )}
      <Button type="submit" disabled={busy} className="mt-1 min-h-12 w-full">
        {busy ? t('signIn.submitting') : t('signIn.submit')}
      </Button>
      {googleClientId() && (
        <div onClickCapture={() => keepNext(next)} onFocus={() => onActive('google')}>
          <p className="my-4 flex items-center gap-3 text-[13px] font-semibold text-muted before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">{t('signIn.or')}</p>
          <GoogleButton intent="signIn" label={t('google.continue')} className={buttonClass('soft', 'w-full min-h-12')} onError={(e) => setError(friendlyMessage(e))} />
        </div>
      )}
    </form>
  );
}

export default function SignInPage() {
  const [active, setActive] = useState<Credential | null>(null);
  return (
    <AuthFrame title={t('signIn.title')} subtitle={t('signIn.subtitle')} aside={<CredentialGuide active={active} google={!!googleClientId()} />}>
      <Suspense fallback={<Loading />}>
        <SignInForm onActive={setActive} />
      </Suspense>
    </AuthFrame>
  );
}
