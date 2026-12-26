import { SplitText } from '~/components/SplitText';
import { site } from '~/lib/site';

/** The closing call to action. */
export function GetStarted() {
  const appUrl = site.apkUrl ?? site.downloadUrl ?? site.appStoreUrl ?? site.googlePlayUrl;
  return (
    <section id="start" style={{ maxWidth: '1240px', margin: '0 auto', padding: '96px 32px' }}>
      <div style={{ color: '#fff', textAlign: 'center', position: 'relative', overflow: 'hidden' }}>
        <h2 className="vp-split" style={{ position: 'relative', margin: '0 auto', textWrap: 'balance' }}>
          <SplitText kind="wv" letters markClass="vp-lime" text="Set up your organization in *five minutes.*" />
        </h2>
        <p style={{ position: 'relative', margin: '20px auto 0', maxWidth: '600px', fontSize: '19px', lineHeight: 1.6 }}>
          <SplitText kind="pw" text="Create an account, choose your organization type, set your policies, and add your first gate. Then invite your guards and staff by username." />
        </p>
        <div style={{ position: 'relative', marginTop: '36px', display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '14px' }}>
          {appUrl ? (
            <a className="vp-btn" href={appUrl} style={{ background: '#2456E8', color: '#fff' }}>{site.apkUrl ? 'Get the Android app' : 'Get the mobile app'}</a>
          ) : (
            <span className="vp-btn vp-soon" style={{ background: '#2456E8', color: '#fff' }}>Mobile app coming soon</span>
          )}
          <a className="vp-btn" href={site.consoleUrl} style={{ background: 'transparent', color: '#fff', border: '1.5px solid rgba(255,255,255,.7)' }}>Open the web console</a>
        </div>
      </div>
    </section>
  );
}
