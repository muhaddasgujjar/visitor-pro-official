import { SplitText } from '~/components/SplitText';
import { sampleQrPath } from '~/content/qr';
import { roles } from '~/content/sections';

/** What each role does, with a visitor pass swinging on its lanyard. */
export function Roles() {
  return (
    <section id="roles" style={{ maxWidth: '1240px', margin: '0 auto', padding: '96px 32px 24px' }}>
      <div className="vp-lan" aria-hidden="true">
        <svg className="vp-lan-rope" viewBox="0 0 640 170" width="640" height="170" fill="none">
          <path className="vp-lanline" pathLength="1" d="M -40 40 C 90 150 170 -20 300 60 S 470 130 600 70" stroke="#fff" strokeWidth="10" strokeLinecap="round" />
        </svg>
        <div className="vp-lan-swing">
          <div className="vp-lan-strap"><span /></div>
          <div className="vp-lan-card vp-lite">
            <div style={{ fontFamily: 'var(--font-mono),monospace', fontSize: '9px', letterSpacing: '.16em', color: '#fff', opacity: '.7' }}>VISITOR PASS</div>
            <div style={{ background: '#fff', borderRadius: '14px', padding: '10px', margin: '14px auto', width: 'fit-content', boxShadow: '0 12px 24px -14px rgba(0,0,0,.5)' }}>
              <svg viewBox="-1.5 -1.5 32 32" width="104" height="104" shapeRendering="crispEdges"><path fill="#0F1B3D" d={sampleQrPath} /></svg>
            </div>
            <div style={{ fontSize: '17px', fontWeight: 600, color: '#fff', letterSpacing: '-.02em' }}>Valid today</div>
            <div style={{ marginTop: '3px', fontSize: '11px', color: '#fff', opacity: '.7' }}>Scan at any gate</div>
          </div>
        </div>
      </div>
      <div style={{ maxWidth: '760px' }}>
        <div className="vp-eb" style={{ fontSize: '14px', fontWeight: 800, color: 'var(--acc)', letterSpacing: '.08em', textTransform: 'uppercase' }}>Who uses it</div>
        <h2 className="vp-split" style={{ margin: '12px 0 0', fontSize: 'clamp(32px,4.4vw,44px)', lineHeight: 1.1, letterSpacing: '-.03em', fontWeight: 800, textWrap: 'balance' }}>
          <SplitText kind="wv" letters text="The right tools for *each person* at the gate." />
        </h2>
      </div>
      <div className="vp-foldgrid" style={{ marginTop: '44px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(260px,100%),1fr))', gap: '20px' }}>
        {roles.map((r) => (
          <div key={r.name} className="vp-card vp-folder" style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: '26px', padding: '28px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
              <span className="vp-tx" style={{ background: r.bg, color: r.fg, borderRadius: '999px', padding: '6px 14px', fontSize: '13px', fontWeight: 800 }}>{r.name}</span>
              <span className="vp-tx" style={{ fontSize: '12px', fontWeight: 700, color: 'var(--muted)', textAlign: 'right' }}>{r.where}</span>
            </div>
            <div className="vp-tx" style={{ fontSize: '19px', fontWeight: 800, lineHeight: 1.3 }}>{r.who}</div>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '9px' }}>
              {r.points.map((point) => (
                <li key={point} className="vp-tx" style={{ display: 'flex', gap: '10px', fontSize: '15px', lineHeight: 1.5, color: 'var(--body)' }}><svg style={{ flex: 'none', marginTop: '3px' }} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#2456E8" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>{point}</li>
              ))}
            </ul>
            <span className="vp-arr" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17L17 7M8 7h9v9" /></svg>
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
