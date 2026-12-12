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

const TOKEN = /^reset_[\w-]{16,200}$/;

/** The emailed reset link, finished in a browser: for a computer, or a phone without the app. */
function ResetForm() {
  const { api } = useSessionApi();
  const token = useSearchParams().get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!TOKEN.test(token)) {
    return (
      <p role="alert" className="rounded-[14px] bg-danger-soft p-4 text-sm font-semibold text-danger">
        {t('reset.missing')}
      </p>
    );
  }
  if (done) {
    return (
      <div>
        <p role="status" className="mb-4 rounded-[14px] bg-success-soft p-4 text-sm font-semibold text-success">
          {t('reset.done')}
        </p>
        <Link href="/sign-in" className="block w-full rounded-[14px] bg-primary p-3 text-center font-bold text-white">
          {t('forgot.back')}
        </Link>
      </div>
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) return setError(t('reset.short'));
    if (password !== confirm) return setError(t('reset.mismatch'));
    setBusy(true);
    setError(null);
    try {
      await api.auth.resetPassword({ token, newPassword: password });
      setDone(true);
    } catch (err) {
      setError(friendlyMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <Field label={t('reset.new')} name="new-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      <Field label={t('reset.confirm')} name="confirm-password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      {error && (
        <p role="alert" className="mb-4 rounded-[14px] bg-danger-soft p-3 text-sm font-semibold text-danger">
          {error}
        </p>
      )}
      <Button type="submit" disabled={busy} className="w-full">
        {t('reset.submit')}
      </Button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthFrame title={t('reset.title')} subtitle={t('reset.subtitle')}>
      <Suspense fallback={<Loading />}>
        <ResetForm />
      </Suspense>
      <p className="mt-5 text-center text-sm">
        <Link href="/forgot-password" className="font-bold text-primary hover:underline">
          {t('reset.newLink')}
        </Link>
      </p>
    </AuthFrame>
  );
}
