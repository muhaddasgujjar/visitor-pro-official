import type { ReactNode } from 'react';

import { t } from '~/i18n';

import { Logo } from './logo';

/** The centred card the signed-out pages share. */
export function AuthFrame({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-[420px] rounded-[28px] border border-border bg-surface p-8 shadow-[0_24px_48px_rgba(15,27,61,.08)]">
        <div className="mb-6 flex items-center gap-3">
          <Logo />
          <span className="text-lg font-extrabold">{t('app.name')}</span>
        </div>
        <h1 className="text-2xl font-extrabold">{title}</h1>
        <p className="mt-1 mb-6 text-sm text-muted">{subtitle}</p>
        {children}
      </div>
    </main>
  );
}
