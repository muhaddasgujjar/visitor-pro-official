import { HowDemo } from '~/components/HowDemo';
import { SplitText } from '~/components/SplitText';
import { css } from '~/lib/css';

/** Follow one visitor from invite to exit. */
export function HowItWorks() {
  return (
    <section id="how" style={{ background: 'var(--bg2)', marginTop: '72px', borderTop: '1px solid var(--line)', borderBottom: '1px solid var(--line)' }}>
      <div className="vp-how-ghost" aria-hidden="true">How it works</div>
      <div style={{ maxWidth: '1240px', margin: '0 auto', padding: '88px 32px' }}>
        <svg className="vp-path" viewBox="0 0 1240 760" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="vpPg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#FFFFFF" />
              <stop offset=".6" stopColor="#BFD0FA" />
              <stop offset="1" stopColor="#E6EDFF" />
            </linearGradient>
          </defs>
          <path d="M 1190 24 C 1140 -40 900 -50 800 70 L 690 260 L 790 400 L 690 540 L 790 670 L 700 744" fill="none" stroke="rgba(255,255,255,.16)" strokeWidth="3" strokeDasharray="3 12" strokeLinecap="round" />
          <path className="vp-pathline" d="M 1190 24 C 1140 -40 900 -50 800 70 L 690 260 L 790 400 L 690 540 L 790 670 L 700 744" pathLength="1" fill="none" stroke="url(#vpPg)" strokeWidth="11" strokeLinecap="round" />
          <circle className="vp-pathdot" r="11" cx="0" cy="0" fill="#0F1B3D" stroke="#fff" strokeWidth="4" />
        </svg>
        <div className="vp-pathicons" aria-hidden="true">
          <span className="vp-pi" style={css({ left: '96%', top: '3.2%', '--k': 1 })}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.7.6 1 1.3 1 2.1h5c0-.8.3-1.5 1-2.1A6 6 0 0 0 12 3z" />
            </svg>
          </span>
          <span className="vp-pi" style={css({ left: '55.6%', top: '34.2%', '--k': 2 })}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="3" width="7" height="7" rx="1" />
              <rect x="14" y="3" width="7" height="7" rx="1" />
              <rect x="3" y="14" width="7" height="7" rx="1" />
              <path d="M14 14h3v3h-3zM20 14v.01M14 20h3M20 17v4" />
            </svg>
          </span>
          <span className="vp-pi" style={css({ left: '55.6%', top: '71%', '--k': 3 })}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" />
              <path d="M9 12l2.2 2.2L15.5 10" />
            </svg>
          </span>
          <span className="vp-pi" style={css({ left: '56.5%', top: '97.9%', '--k': 4 })}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9" /></svg>
          </span>
        </div>
        <div style={{ maxWidth: '720px' }}>
          <div className="vp-eb" style={{ fontSize: '14px', fontWeight: 800, color: 'var(--acc)', letterSpacing: '.08em', textTransform: 'uppercase' }}>How it works</div>
          <h2 className="vp-zoomh" style={{ margin: '12px 0 0', fontSize: 'clamp(32px,4.4vw,44px)', lineHeight: 1.1, letterSpacing: '-.03em', fontWeight: 800, textWrap: 'balance' }}>
            <SplitText kind="wv" text="Follow one visitor from *invite to exit*." />
          </h2>
          <p style={{ margin: '16px 0 0', fontSize: '18px', lineHeight: 1.6, color: 'var(--body)' }}>
            <SplitText kind="pw" text="Pick a step to see the screen your team uses. The visitor never installs anything." />
          </p>
        </div>
        <HowDemo />
      </div>
    </section>
  );
}
