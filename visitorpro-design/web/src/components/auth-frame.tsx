import type { ReactNode } from 'react';

import { t } from '~/i18n';

import { Logo } from './logo';
import { Avatar, cx } from './ui';

const FLOAT = 'rounded-[22px] bg-white text-ink shadow-[0_30px_60px_-24px_rgb(6_16_54/.6)]';

/** A look at the product: sample people, nothing real. Hidden from screen readers. */
function Showcase() {
  const people: [string, string, boolean][] = [
    ['Rina Sari', '9:12', true],
    ['Usman Tariq', '9:40', true],
    ['Sana Malik', '10:30', false],
  ];
  return (
    <div className="relative mx-auto h-[372px] w-full max-w-[430px]">
      <div className={cx(FLOAT, 'absolute top-0 left-0 w-[290px] p-5')}>
        <p className="text-sm font-semibold text-muted">{t('auth.sample.onSite')}</p>
        <p className="mt-1 text-[44px] font-semibold leading-none tracking-[-0.045em]">24</p>
        <span className="mt-4 block h-3 overflow-hidden rounded-full bg-surface-tint">
          <span className="hatched block h-full w-3/5 rounded-full bg-primary" />
        </span>
      </div>
      <div className={cx(FLOAT, 'absolute right-0 bottom-0 w-[300px] p-3')}>
        {people.map(([name, at, inside]) => (
          <div key={name} className="flex items-center gap-3 rounded-[14px] p-2">
            <Avatar name={name} size={34} />
            <span className="min-w-0 flex-1 truncate text-sm font-bold">{name}</span>
            <span className={cx('rounded-full px-2.5 py-1 text-xs font-bold', inside ? 'bg-success-soft text-success' : 'bg-primary-soft text-primary-dark')}>
              {t(inside ? 'auth.sample.checkedIn' : 'auth.sample.expected')} {at}
            </span>
          </div>
        ))}
      </div>
      <div className={cx(FLOAT, 'absolute top-3 right-0 flex w-[128px] rotate-6 flex-col items-center p-3.5')}>
        <svg width="72" height="72" viewBox="0 0 21 21" shapeRendering="crispEdges">
          <path
            fill="#0F1B3D"
            d="M0 0h7v7H0zM1 1v5h5V1zM2 2h3v3H2zM14 0h7v7h-7zM15 1v5h5V1zM16 2h3v3h-3zM0 14h7v7H0zM1 15v5h5v-5zM2 16h3v3H2zM9 0h2v2H9zM11 3h2v2h-2zM8 5h2v3H8zM0 9h3v1H0zM4 8h2v3H4zM9 9h3v3H9zM13 8h2v2h-2zM17 9h3v2h-3zM8 13h2v3H8zM12 13h3v2h-3zM17 13h2v3h-2zM10 17h3v2h-3zM15 17h2v4h-2zM19 18h2v2h-2zM8 19h2v2H8z"
            fillRule="evenodd"
          />
        </svg>
        <p className="mt-2 text-xs font-bold">{t('auth.sample.pass')}</p>
        <p className="text-[11px] font-semibold text-success">{t('auth.sample.valid')}</p>
      </div>
    </div>
  );
}

function BrandPanel() {
  return (
    <aside className="brand-surface relative hidden w-[52%] flex-none flex-col justify-between gap-10 overflow-hidden rounded-[28px] p-10 lg:flex xl:p-12">
      <div
        aria-hidden
        className="absolute inset-0 bg-[linear-gradient(rgb(255_255_255/.07)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255/.07)_1px,transparent_1px)] bg-size-[52px_52px] mask-[radial-gradient(80%_70%_at_60%_30%,#000,transparent)]"
      />
      <div aria-hidden className="relative">
        <Showcase />
      </div>
      <div className="relative">
        <p className="max-w-[12em] text-[36px] font-semibold leading-[1.08] tracking-[-0.045em] text-balance xl:text-[44px]">{t('auth.headline')}</p>
        <p className="mt-4 max-w-[28em] text-base leading-relaxed text-white/90">{t('auth.body')}</p>
      </div>
    </aside>
  );
}

/** The signed-out pages: the form, and on wide windows a look at the product beside it. */
export function AuthFrame({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-bg p-3 sm:p-6">
      <div className="flex min-h-[calc(100vh-24px)] w-full max-w-[1240px] rounded-[36px] bg-surface p-3 shadow-panel sm:min-h-[min(760px,calc(100vh-48px))]">
        <main className="flex min-w-0 flex-1 flex-col px-4 py-5 sm:px-8 sm:py-6">
          <div className="flex items-center gap-2.5">
            <Logo size={40} />
            <span className="text-[17px] font-bold tracking-tight">{t('app.name')}</span>
          </div>
          <div className="mx-auto my-auto w-full max-w-[380px] animate-rise py-8">
            <h1 className="text-[34px] font-semibold leading-tight tracking-[-0.045em] sm:text-[40px]">{title}</h1>
            <p className="mt-2 mb-7 text-[15px] text-muted">{subtitle}</p>
            {children}
          </div>
        </main>
        <BrandPanel />
      </div>
    </div>
  );
}
