import { AppTour } from '~/components/AppTour';
import { SplitText } from '~/components/SplitText';
import { StoreButtons } from '~/components/StoreButtons';
import { appExtras } from '~/content/tour';

/** The guided tour of the mobile app. */
export function AppGuide() {
  return (
    <section id="app" style={{ maxWidth: '1240px', margin: '0 auto', padding: '96px 32px 24px' }}>
      <div style={{ maxWidth: '760px', margin: '0 auto', textAlign: 'center' }}>
        <div className="vp-eb" style={{ fontSize: '14px', fontWeight: 800, color: 'var(--acc)', letterSpacing: '.08em', textTransform: 'uppercase' }}>The mobile app</div>
        <h2 className="vp-split" style={{ margin: '12px 0 0', fontSize: 'clamp(32px,4.4vw,44px)', lineHeight: 1.1, letterSpacing: '-.03em', fontWeight: 800, textWrap: 'balance' }}>
          <SplitText kind="wv" letters text="A guided tour of the app, *screen by screen*." />
        </h2>
        <p style={{ margin: '16px 0 0', fontSize: '18px', lineHeight: 1.6, color: 'var(--body)' }}>
          <SplitText kind="pw" text="For guards, reception and hosts on iPhone and Android. Follow the seven steps, or tap any one to jump straight to its screen." />
        </p>
      </div>
      <AppTour />
      <StoreButtons />
      <div style={{ marginTop: '44px', display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '10px' }}>
        <span className="vp-ts" style={{ fontSize: '14px', fontWeight: 700, color: 'var(--muted)', alignSelf: 'center', marginRight: '4px' }}>Also in the app</span>
        {appExtras.map((text) => (
          <span key={text} className="vp-ts" style={{ background: 'var(--tint)', color: 'var(--acc-d)', borderRadius: '999px', padding: '8px 14px', fontSize: '14px', fontWeight: 700 }}>{text}</span>
        ))}
      </div>
    </section>
  );
}
