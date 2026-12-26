import { HeroWords } from '~/components/HeroWords';
import { SplitText } from '~/components/SplitText';
import { css } from '~/lib/css';

/** Letters that type in one after the other. `start` is the place of the first one in the whole headline. */
function Typed({ text, start }: { text: string; start: number }) {
  const words = text.split(' ');
  return words.map((word, w) => {
    const offset = start + words.slice(0, w).join(' ').length + (w ? 1 : 0);
    return (
      <span key={w}>
        <span className="vp-wm2">
          {[...word].map((letter, i) => (
            <span key={i} className="vp-ch" style={css({ '--c': offset + i })}>
              {letter}
            </span>
          ))}
        </span>{' '}
      </span>
    );
  });
}

const Arrow = ({ size, color }: { size: number; color: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

export function Hero() {
  return (
    <section id="top" className="vp-hero vp-ahero" style={{ position: 'relative', overflow: 'hidden', background: 'var(--bg)' }}>
      <div className="vp-ah-top" style={{ position: 'relative', maxWidth: '1100px', margin: '0 auto', padding: '70px 32px 0', textAlign: 'center' }}>
        <div className="vp-rise" style={{ animationDelay: '.05s', display: 'inline-flex', alignItems: 'center', gap: '10px', background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: '999px', padding: '5px 14px 5px 5px', fontSize: '12.5px', fontWeight: 700, color: 'var(--body)', boxShadow: '0 8px 20px -14px rgba(15,27,61,.4)' }}>
          <span style={{ background: '#2456E8', color: '#fff', borderRadius: '999px', padding: '4px 10px', fontSize: '11px', letterSpacing: '.06em' }}>NEW</span>
          Signed QR passes that work offline
        </div>
        <h1 className="vp-ah-h1" style={{ margin: '26px 0 0', fontWeight: 600, color: 'var(--ink2)' }}>
          <span className="vp-sr">Retire the paper register at your gate, front desk, loading bay, campus, hotel or event.</span>
          <span aria-hidden="true">
            <span className="vp-hline">
              <Typed text="Retire the paper register" start={0} />
            </span>
            <br />
            <span className="vp-hline">
              <Typed text="at your" start={26} />
              <span className="vp-wm">
                <span className="vp-wd vp-wlast" style={css({ '--i': 6 })}>
                  <HeroWords />
                </span>
              </span>
            </span>
          </span>
        </h1>
        <p className="vp-rise vp-ah-p" style={{ animationDelay: '.8s', margin: '22px 0 0', fontSize: '16.5px', lineHeight: 1.65, color: 'var(--muted3)', maxWidth: '380px', textWrap: 'pretty' }}>
          <SplitText kind="hw" text="Guards scan a QR pass in the app. Admins see who is on site, and every vehicle and item, from the web console." />
        </p>
        <div className="vp-ah-btns">
          <div className="vp-rise" style={{ animationDelay: '.95s', marginTop: '30px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '14px 22px' }}>
            <a className="vp-btn vp-dark" href="#start" style={{ minHeight: '56px', padding: '0 8px 0 26px', gap: '18px', borderRadius: '999px' }}>
              Get the mobile app
              <span style={{ width: '40px', height: '40px', borderRadius: '50%', background: '#0F1B3D', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Arrow size={18} color="#fff" />
              </span>
            </a>
            <a href="#console" style={{ fontSize: '15px', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              Explore the web console
              <Arrow size={16} color="currentColor" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
