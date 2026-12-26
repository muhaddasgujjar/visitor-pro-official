'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent } from 'react';

import { friendlyMessage } from '@/api/errors';

import { AuthFrame } from '~/components/auth-frame';
import { Field } from '~/components/field';
import { useSessionApi } from '~/components/providers';
import { Button, Loading } from '~/components/ui';
import { t } from '~/i18n';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Username or email; the username typed on the sign-in page arrives as ?username=. */
function ForgotForm() {
  const { api } = useSessionApi();
  const typed = useSearchParams().get('username')?.trim() ?? '';
  const [login, setLogin] = useState(typed);
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const value = login.trim().toLowerCase();
    if (!value) return setError(t('forgot.required'));
    if (value.includes('@') && !EMAIL.test(value)) return setError(t('forgot.invalidEmail'));
    setBusy(true);
    setError(null);
    try {
      // The API answers 202 whether or not an account matches.
      await api.auth.forgotPassword(value.includes('@') ? { email: value } : { username: value });
      setSent(value);
    } catch (err) {
      setError(friendlyMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <p role="status" className="rounded-control bg-success-soft p-4 text-sm font-semibold text-success">
        {t('forgot.sent', { email: sent })}
      </p>
    );
  }
  return (
    <form onSubmit={submit} noValidate>
      <Field label={t('forgot.email')} name="login" autoComplete="username" autoCapitalize="none" spellCheck={false} value={login} onChange={(e) => setLogin(e.target.value)} />
      {error && (
        <p role="alert" className="mb-4 rounded-control bg-danger-soft p-3 text-sm font-semibold text-danger">
          {error}
        </p>
      )}
      <Button type="submit" disabled={busy} className="w-full">
        {t('forgot.submit')}
      </Button>
    </form>
  );
}

export default function ForgotPasswordPage() {
  return (
    <AuthFrame title={t('forgot.title')} subtitle={t('forgot.subtitle')}>
      <Suspense fallback={<Loading />}>
        <ForgotForm />
      </Suspense>
      <p className="mt-5 text-center text-sm">
        <Link href="/sign-in" className="font-bold text-primary hover:underline">
          {t('forgot.back')}
        </Link>
      </p>
    </AuthFrame>
  );
}
