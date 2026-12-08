'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';

import { friendlyMessage } from '@/api/errors';

import { AuthFrame } from '~/components/auth-frame';
import { Field } from '~/components/field';
import { useSessionApi } from '~/components/providers';
import { Button } from '~/components/ui';
import { t } from '~/i18n';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPasswordPage() {
  const { api } = useSessionApi();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const value = email.trim();
    if (!EMAIL.test(value)) return setError(t('forgot.invalidEmail'));
    setBusy(true);
    setError(null);
    try {
      // The API answers 202 whether or not the email has an account.
      await api.auth.forgotPassword({ email: value });
      setSent(value);
    } catch (err) {
      setError(friendlyMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthFrame title={t('forgot.title')} subtitle={t('forgot.subtitle')}>
      {sent ? (
        <p role="status" className="rounded-[14px] bg-success-soft p-4 text-sm font-semibold text-success">
          {t('forgot.sent', { email: sent })}
        </p>
      ) : (
        <form onSubmit={submit} noValidate>
          <Field label={t('forgot.email')} name="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          {error && (
            <p role="alert" className="mb-4 rounded-[14px] bg-danger-soft p-3 text-sm font-semibold text-danger">
              {error}
            </p>
          )}
          <Button type="submit" disabled={busy} className="w-full">
            {t('forgot.submit')}
          </Button>
        </form>
      )}
      <p className="mt-5 text-center text-sm">
        <Link href="/sign-in" className="font-bold text-primary hover:underline">
          {t('forgot.back')}
        </Link>
      </p>
    </AuthFrame>
  );
}
