import { SplitText } from '~/components/SplitText';
import { paperProblems, proAnswers } from '~/content/sections';

/** Paper register against Visitor Pro. */
export function Why() {
  return (
    <section id="why" style={{ maxWidth: '1240px', margin: '0 auto', padding: '72px 32px 24px' }}>
      <div style={{ maxWidth: '720px' }}>
        <div className="vp-eb" style={{ fontSize: '14px', fontWeight: 800, color: 'var(--acc)', letterSpacing: '.08em', textTransform: 'uppercase' }}>Why Visitor Pro</div>
        <h2 className="vp-split" style={{ margin: '12px 0 0', fontSize: 'clamp(32px,4.4vw,44px)', lineHeight: 1.1, letterSpacing: '-.03em', fontWeight: 800, textWrap: 'balance' }}>
          <SplitText kind="sw" text="A paper register can't tell you *who is still inside*." />
        </h2>
      </div>
      <div style={{ marginTop: '40px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(420px,100%),1fr))', gap: '24px' }}>
        <div className="vp-gl" style={{ background: 'var(--surface)', border: '1.5px dashed var(--line2)', borderRadius: '28px', padding: '32px' }}>
          <div className="vp-tx" style={{ fontSize: '14px', fontWeight: 800, color: 'var(--bad)', letterSpacing: '.06em', textTransform: 'uppercase' }}>Paper register</div>
          <ul style={{ listStyle: 'none', margin: '18px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {paperProblems.map((text) => (
              <li key={text} className="vp-tx" style={{ display: 'flex', gap: '12px', fontSize: '17px', lineHeight: 1.5, color: 'var(--body)' }}><svg style={{ flex: 'none', marginTop: '3px' }} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#B42318" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>{text}</li>
            ))}
          </ul>
        </div>
        <div className="vp-glb" style={{ background: '#2456E8', borderRadius: '28px', padding: '32px', color: '#fff' }}>
          <div className="vp-tx" style={{ fontSize: '14px', fontWeight: 800, color: '#C9D8FF', letterSpacing: '.06em', textTransform: 'uppercase' }}>Visitor Pro</div>
          <ul style={{ listStyle: 'none', margin: '18px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {proAnswers.map((text) => (
              <li key={text} className="vp-tx" style={{ display: 'flex', gap: '12px', fontSize: '17px', lineHeight: 1.5 }}><svg style={{ flex: 'none', marginTop: '3px' }} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#5EE6A8" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>{text}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
