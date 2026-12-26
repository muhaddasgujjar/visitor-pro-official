import QRCode from 'qrcode';

import { Dismissible } from '~/components/Dismissible';
import { ScanButton } from '~/components/ScanButton';
import { ShieldIcon } from '~/components/ShieldIcon';
import { StoreLink } from '~/components/StoreButtons';
import { site } from '~/lib/site';

const small = { minHeight: '44px', padding: '0 16px', borderRadius: '14px', fontSize: '13.5px', gap: '8px', whiteSpace: 'nowrap' } as const;

/** The code for a link as one SVG path, one unit per cell. Made while the site is built. */
function qrPath(url: string) {
  const { data, size } = QRCode.create(url).modules;
  return { size, path: Array.from(data, (cell, i) => (cell ? `M${i % size} ${Math.floor(i / size)}h1v1h-1z` : '')).join('') };
}

/** Sits at the bottom of the window until the footer comes up. */
export function DownloadBar() {
  const published = Boolean(site.appStoreUrl || site.googlePlayUrl || process.env.APP_DOWNLOAD_URL);
  const status = published ? 'For iPhone and Android' : site.apkUrl ? 'Try it on Android. iPhone is coming soon' : 'Coming soon for iPhone and Android';
  return (
    <div className="vp-barwrap" style={{ position: 'sticky', bottom: 0, height: 0, zIndex: 60 }}>
      <Dismissible className="vp-dlbar" label="Get the Visitor Pro app">
        <span style={{ flex: 'none', width: '44px', height: '44px', background: '#2456E8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <ShieldIcon />
        </span>
        <div style={{ minWidth: 0, flex: '1 1 auto', lineHeight: 1.3 }}>
          <div style={{ whiteSpace: 'nowrap', fontSize: '15.5px', fontWeight: 800, letterSpacing: '-.01em' }}>
            <span className="vp-dl-long">Get the </span>Visitor Pro app
          </div>
          <div className="vp-dl-sub" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: '12.5px', fontWeight: 600, color: 'var(--muted)' }}>
            {status}
          </div>
        </div>
        <div className="vp-dl-stores" style={{ display: 'flex', gap: '8px' }}>
          <StoreLink href={site.appStoreUrl} style={small}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="6" y="2" width="12" height="20" rx="3" />
              <path d="M11 18h2" />
            </svg>
            App Store
          </StoreLink>
          <StoreLink href={site.googlePlayUrl ?? site.apkUrl} style={small}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.5z" />
            </svg>
            {site.apkUrl ? 'Android' : 'Google Play'}
          </StoreLink>
        </div>
        <a className="vp-btn vp-primary vp-dl-get" href="#start" style={{ minHeight: '44px', padding: '0 18px', borderRadius: '14px', fontSize: '14px' }}>Get the app</a>
        {site.downloadUrl && <ScanButton {...qrPath(site.downloadUrl)} />}
      </Dismissible>
    </div>
  );
}
