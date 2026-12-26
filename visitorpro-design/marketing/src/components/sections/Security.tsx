import { SplitText } from '~/components/SplitText';
import { securityPoints } from '~/content/sections';

export function Security() {
  return (
    <section id="security" style={{ background: '#0F1B3D', marginTop: '96px', color: '#fff' }}>
      <div className="vp-secgrid" aria-hidden="true" />
      <div className="vp-secbeam" aria-hidden="true" />
      <div style={{ position: 'relative', maxWidth: '1240px', margin: '0 auto', padding: '96px 32px' }}>
        <div className="vp-shield" aria-hidden="true">
          <i className="vp-sh-ring r1" />
          <i className="vp-sh-ring r2" />
          <i className="vp-sh-ring r3" />
          <div className="vp-sh-orbit">
            <span className="o1">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="5" y="11" width="14" height="10" rx="2" />
                <path d="M8 11V7a4 4 0 018 0v4" />
              </svg>
            </span>
            <span className="o2">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="8" cy="15" r="4" />
                <path d="M11 12l9-9M16 7l3 3" />
              </svg>
            </span>
            <span className="o3">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </span>
            <span className="o4">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" /></svg>
            </span>
          </div>
          <svg className="vp-sh-core" viewBox="0 0 120 140" width="150" height="175">
            <defs>
              <linearGradient id="vpShg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#7FA6FF" />
                <stop offset="1" stopColor="#2456E8" />
              </linearGradient>
            </defs>
            <path d="M60 6l46 18v36c0 32-20 58-46 74C34 118 14 92 14 60V24z" fill="url(#vpShg)" stroke="rgba(255,255,255,.7)" strokeWidth="2.5" />
            <path className="vp-sh-tick" pathLength="1" d="M38 70l16 16 30-34" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div className="vp-sh-scan" />
        </div>
        <div style={{ maxWidth: '760px' }}>
          <div className="vp-eb" style={{ fontSize: '14px', fontWeight: 800, color: '#8FB0FF', letterSpacing: '.08em', textTransform: 'uppercase' }}>Security and privacy</div>
          <h2 className="vp-split" style={{ margin: '12px 0 0', fontSize: 'clamp(32px,4.4vw,44px)', lineHeight: 1.1, letterSpacing: '-.03em', fontWeight: 800, textWrap: 'balance' }}>
            <SplitText kind="sw" text="Built for the most sensitive thing you collect: people's IDs." />
          </h2>
          <p style={{ margin: '16px 0 0', fontSize: '18px', lineHeight: 1.6, color: 'rgba(255,255,255,.72)' }}>
            <SplitText kind="pw" text="Visitor Pro stores ID numbers and photos, so protection is part of how it is built, not an add-on." />
          </p>
        </div>
        <div className="vp-secchips" aria-hidden="true">
          <span className="vp-tx"><i />Masked IDs</span>
          <span className="vp-tx"><i />Expiring photo links</span>
          <span className="vp-tx"><i />Append-only audit log</span>
          <span className="vp-tx"><i />Role-based access</span>
        </div>
        <div style={{ marginTop: '28px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(340px,100%),1fr))', gap: '18px' }}>
          {securityPoints.map((s) => (
            <div key={s.n} className="vp-sec-card" style={{ background: 'rgba(255,255,255,.06)', border: '1px solid rgba(255,255,255,.14)', borderRadius: '24px', padding: '28px' }}>
              <div style={{ width: '44px', height: '44px', borderRadius: '50%', background: '#2456E8', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '16px', fontWeight: 700 }}>{s.n}</div>
              <div className="vp-tx" style={{ marginTop: '18px', fontSize: '20px', fontWeight: 800 }}>{s.title}</div>
              <div className="vp-tx" style={{ marginTop: '8px', fontSize: '15.5px', lineHeight: 1.6, color: 'rgba(255,255,255,.72)' }}>{s.text}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
