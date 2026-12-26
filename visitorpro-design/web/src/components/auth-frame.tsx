import type { ReactNode } from 'react';

import { t } from '~/i18n';

import { GoogleMark } from './google-button';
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
          <span className="block h-full w-3/5 rounded-full bg-primary" />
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

const PANEL = 'brand-surface relative hidden w-[54%] flex-none flex-col overflow-hidden rounded-[22px] lg:flex';

const PanelGrid = () => (
  <div
    aria-hidden
    className="absolute inset-0 bg-[linear-gradient(rgb(255_255_255/.07)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255/.07)_1px,transparent_1px)] bg-size-[52px_52px] mask-[radial-gradient(80%_70%_at_60%_30%,#000,transparent)]"
  />
);

function BrandPanel() {
  return (
    <aside className={cx(PANEL, 'justify-between gap-10 p-10 xl:p-12')}>
      <PanelGrid />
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

export type Credential = 'username' | 'password' | 'google';

const Badge = ({ n, on }: { n: number; on: boolean }) => (
  <span aria-hidden className={cx('flex h-6 w-6 flex-none items-center justify-center rounded-full text-xs font-bold transition', on ? 'bg-[#ffd166] text-ink' : 'bg-white text-primary-dark ring-1 ring-primary/30')}>
    {n}
  </span>
);

/** The app's sign-in screen with a number on each thing to enter; the one being filled in lights up. */
function PhoneScreen({ active, google }: { active: Credential | null; google: boolean }) {
  const box = (on: boolean) => cx('relative flex h-10 items-center rounded-[12px] border bg-white px-3 text-[13px] font-semibold text-ink transition', on ? 'border-primary ring-4 ring-[#ffd166]' : 'border-border-strong');
  const pin = (n: number, on: boolean) => (
    <span className="absolute -top-2.5 -right-2.5">
      <Badge n={n} on={on} />
    </span>
  );
  return (
    <div aria-hidden className="w-[232px] flex-none rounded-[40px] bg-navy p-2 shadow-[0_40px_70px_-24px_rgb(6_16_54/.75)] xl:w-[262px]">
      <div className="flex min-h-[470px] flex-col rounded-[32px] bg-white px-4 pt-3 pb-5 text-ink xl:min-h-[510px] xl:px-5">
        <span className="mx-auto h-5 w-20 rounded-full bg-navy" />
        <span className="mt-6">
          <Logo size={40} />
        </span>
        <p className="mt-4 text-xl font-bold tracking-tight">{t('guide.phoneTitle')}</p>
        <p className="mt-1 text-xs font-semibold text-muted">{t('guide.phoneSubtitle')}</p>
        <p className="mt-5 mb-1.5 text-xs font-bold text-ink-soft">{t('guide.username')}</p>
        <div className={box(active === 'username')}>
          {t('guide.sampleUsername')}
          {pin(1, active === 'username')}
        </div>
        <p className="mt-4 mb-1.5 text-xs font-bold text-ink-soft">{t('guide.password')}</p>
        <div className={cx(box(active === 'password'), 'tracking-[0.2em]')}>
          ••••••••••
          {pin(2, active === 'password')}
        </div>
        <span className="mt-5 flex h-10 items-center justify-center rounded-[12px] bg-primary text-[13px] font-bold text-white">{t('signIn.submit')}</span>
        {google && (
          <>
            <span className="my-3 text-center text-[11px] font-semibold text-muted">{t('signIn.or')}</span>
            <div className={cx(box(active === 'google'), 'justify-center gap-2')}>
              <GoogleMark size={16} />
              {t('google.continue')}
              {pin(3, active === 'google')}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** Beside the sign-in form: which username and which password are meant. */
export function CredentialGuide({ active, google }: { active: Credential | null; google: boolean }) {
  const steps: [Credential, string, string][] = [
    ['username', t('guide.username'), t('guide.usernameBody')],
    ['password', t('guide.password'), t('guide.passwordBody')],
  ];
  if (google) steps.push(['google', t('guide.google'), t('guide.googleBody')]);
  return (
    <aside className={cx(PANEL, 'justify-center p-7 xl:p-10')}>
      <PanelGrid />
      <div className="relative flex items-center gap-7 xl:gap-10">
        <PhoneScreen active={active} google={google} />
        <div className="min-w-0">
          <h2 className="text-2xl font-bold tracking-[-0.03em] xl:text-[28px]">{t('guide.title')}</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-white/90">{t('guide.lead')}</p>
          <ol className="mt-6 flex flex-col gap-5">
            {steps.map(([key, title, body], i) => (
              <li key={key} className="flex gap-3">
                <Badge n={i + 1} on={active === key} />
                <div>
                  <p className="text-[15px] font-bold leading-6">{title}</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-white/90">{body}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-6 border-t border-white/25 pt-4 text-[13px] leading-relaxed text-white/90">{t('guide.none')}</p>
        </div>
      </div>
    </aside>
  );
}

/** The signed-out pages: the form, and on wide windows a look at the product (or `aside`) beside it. */
export function AuthFrame({ title, subtitle, aside = <BrandPanel />, children }: { title: string; subtitle: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-bg p-3 sm:p-6">
      <div className="flex min-h-[calc(100vh-24px)] w-full max-w-[1280px] rounded-[28px] bg-surface p-3 shadow-panel sm:min-h-[min(760px,calc(100vh-48px))]">
        <main className="flex min-w-0 flex-1 flex-col px-4 py-5 sm:px-8 sm:py-6">
          <div className="flex items-center gap-2.5">
            <Logo size={40} />
            <span className="text-[17px] font-bold tracking-tight">{t('app.name')}</span>
          </div>
          <div className="mx-auto my-auto w-full max-w-[380px] animate-rise py-8">
            <h1 className="text-[30px] font-bold leading-tight tracking-[-0.03em] sm:text-[34px]">{title}</h1>
            <p className="mt-2 mb-7 text-[15px] text-muted">{subtitle}</p>
            {children}
          </div>
        </main>
        {aside}
      </div>
    </div>
  );
}
