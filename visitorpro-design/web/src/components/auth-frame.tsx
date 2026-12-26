import type { ReactNode } from 'react';

import { t, type TranslationKey } from '~/i18n';

import { Logo } from './logo';

const POINTS: TranslationKey[] = ['auth.point.live', 'auth.point.passes', 'auth.point.audit'];

function BrandPanel() {
  return (
    <aside className="navy-surface relative m-3 hidden w-[46%] flex-col justify-between overflow-hidden rounded-[28px] p-12 lg:flex">
      <div
        aria-hidden
        className="absolute inset-0 bg-[linear-gradient(rgb(255_255_255/.05)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255/.05)_1px,transparent_1px)] bg-size-[56px_56px] mask-[radial-gradient(80%_70%_at_70%_30%,#000,transparent)]"
      />
      <div aria-hidden className="absolute -right-32 -bottom-40 h-[460px] w-[460px] rounded-full border border-white/10" />
      <div aria-hidden className="absolute -right-12 -bottom-20 h-[260px] w-[260px] rounded-full border border-white/15" />
      <div className="relative flex items-center gap-3">
        <Logo size={40} />
        <span className="text-lg font-extrabold tracking-tight">{t('app.name')}</span>
      </div>
      <div className="relative">
        <p className="max-w-[11em] text-[52px] font-bold leading-[1.04] tracking-[-0.045em] text-balance">{t('auth.headline')}</p>
        <p className="mt-5 max-w-[26em] text-[17px] leading-relaxed text-white/75">{t('auth.body')}</p>
      </div>
      <ul className="relative flex flex-col gap-3.5 text-[15px] font-semibold text-white/85">
        {POINTS.map((key) => (
          <li key={key} className="flex items-center gap-3">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#5EE6A8" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
            {t(key)}
          </li>
        ))}
      </ul>
    </aside>
  );
}

/** The signed-out pages: the brand on one side (wide windows only), the form on the other. */
export function AuthFrame({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="flex min-h-screen bg-surface">
      <BrandPanel />
      <main className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-[400px] animate-rise">
          <div className="mb-10 lg:hidden">
            <Logo size={44} />
          </div>
          <h1 className="text-[32px] font-extrabold leading-tight tracking-[-0.035em]">{title}</h1>
          <p className="mt-2 mb-8 text-[15px] text-muted">{subtitle}</p>
          {children}
        </div>
      </main>
    </div>
  );
}
