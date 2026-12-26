import type { CSSProperties, ReactNode } from 'react';

import { site } from '~/lib/site';

/** A link to a store or the test app, or the same button without a link while the app is not published there. */
export function StoreLink({ href, style, children }: { href: string | null; style: CSSProperties; children: ReactNode }) {
  if (!href) {
    return (
      <span className="vp-btn vp-dark vp-soon" style={style}>
        {children}
      </span>
    );
  }
  return (
    <a className="vp-btn vp-dark" href={href} style={style}>
      {children}
    </a>
  );
}

const large: CSSProperties = { minHeight: '54px', padding: '0 22px', gap: '12px', borderRadius: '16px' };

function Label({ small, name }: { small: string; name: string }) {
  return (
    <span style={{ textAlign: 'left', lineHeight: 1.15 }}>
      <span style={{ display: 'block', fontSize: '10.5px', fontWeight: 600, opacity: 0.8 }}>{small}</span>
      {name}
    </span>
  );
}

export function StoreButtons() {
  return (
    <>
    <div style={{ marginTop: '40px', display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '12px' }}>
      <StoreLink href={site.appStoreUrl} style={large}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="6" y="2.5" width="12" height="19" rx="3" />
          <path d="M11 18h2" />
        </svg>
        <Label small={site.appStoreUrl ? 'Download on the' : 'Coming soon on the'} name="App Store" />
      </StoreLink>
      <StoreLink href={site.googlePlayUrl ?? site.apkUrl} style={large}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 3l14 9-14 9z" />
        </svg>
        {site.apkUrl ? <Label small="Download the test app" name="Android" /> : <Label small={site.googlePlayUrl ? 'Get it on' : 'Coming soon on'} name="Google Play" />}
      </StoreLink>
    </div>
    {site.apkUrl && (
      <p style={{ margin: '14px auto 0', maxWidth: '520px', textAlign: 'center', fontSize: '14px', lineHeight: 1.55, color: 'var(--muted)' }}>
        A test version for Android 7 or newer. If your phone asks, allow your browser to install apps. The app is coming to Google Play soon.
      </p>
    )}
    </>
  );
}
