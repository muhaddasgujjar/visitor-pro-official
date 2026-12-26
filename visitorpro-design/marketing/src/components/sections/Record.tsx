import { SplitText } from '~/components/SplitText';
import { confetti } from '~/content/confetti';
import { organizations } from '~/content/organizations';
import { recordNumbers } from '~/content/sections';
import { css } from '~/lib/css';

const ICONS = [
  <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><path d="M14 14h3v3h-3zM20 14v3M14 20h3M20 20h1" /></>,
  <><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M8.5 12l2.5 2.5L15.5 10" /></>,
  <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" /></>,
  <><path d="M14 3h6v18h-6" /><path d="M3 12h11M10 8l4 4-4 4" /></>,
  <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  <><path d="M6 16V11a6 6 0 0112 0v5l2 2H4z" /><path d="M10 21h4" /></>,
  <><path d="M5 16l1.5-5.5A2 2 0 018.4 9h7.2a2 2 0 011.9 1.5L19 16" /><rect x="3" y="16" width="18" height="4" rx="1.5" /><circle cx="7.5" cy="18" r=".6" /><circle cx="16.5" cy="18" r=".6" /></>,
  <><path d="M3 8l9-5 9 5v8l-9 5-9-5z" /><path d="M3 8l9 5 9-5M12 13v8" /></>,
  <><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="11" r="2" /><path d="M6 16c.5-1.8 2-2.5 3-2.5s2.5.7 3 2.5M14.5 10h4M14.5 13.5h3" /></>,
  <><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>,
  <><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4h6v3H9zM9 12h6M9 16h4" /></>,
  <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>,
  <><rect x="7" y="2" width="10" height="20" rx="2.5" /><path d="M11 18h2" /></>,
  <><circle cx="8" cy="15" r="4" /><path d="M11 12l9-9M16 7l3 3M14 9l2 2" /></>,
  <><path d="M4 21V5a1 1 0 011-1h9a1 1 0 011 1v16M15 10h4a1 1 0 011 1v10M2 21h20M8 8h3M8 12h3M8 16h3" /></>,
  <><circle cx="9" cy="8" r="3.5" /><path d="M2 20c0-3.5 3-6 7-6s7 2.5 7 6M16 4.5a3.5 3.5 0 010 7M18 14.5c2.2.7 4 2.5 4 5.5" /></>,
];

function IconSet() {
  return (
    <div className="vp-zz-set">
      {ICONS.map((icon, i) => (
        <span key={i} className="vp-ic">
          <svg viewBox="0 0 24 24" width="30" height="30" fill="none" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            {icon}
          </svg>
        </span>
      ))}
    </div>
  );
}

/** What gets recorded, the numbers, and who it is set up for. */
export function Record() {
  return (
    <section className="vp-num" id="record" aria-labelledby="vp-num-h">
      <div className="vp-conf" aria-hidden="true">
        {confetti.map(([left, d, delay, w, h, dx, r, c]) => (
          <i key={left + delay} style={css({ left, '--d': d, animationDelay: delay, '--w': w, '--h': h, '--dx': dx, '--r': r, '--c': c })} />
        ))}
      </div>
      <div className="vp-num-head">
        <h2 id="vp-num-h" className="vp-split vp-num-h">
          <SplitText kind="sw" text={"Every visitor,\non the record."} />
        </h2>
        <p className="vp-num-sub">
          <SplitText kind="pw" text="Identity, photo, vehicle, items and exit time are captured at the gate and searchable from the console." />
        </p>
        <div className="vp-num-av">
          <div style={{ display: 'flex' }} aria-hidden="true">
            <span style={{ width: '38px', height: '38px', borderRadius: '50%', background: '#2456E8', color: '#fff', border: '2.5px solid var(--bg2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px', fontWeight: 800 }}>A</span>
            <span style={{ width: '38px', height: '38px', borderRadius: '50%', background: '#1F9B73', color: '#fff', border: '2.5px solid var(--bg2)', marginLeft: '-11px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px', fontWeight: 800 }}>S</span>
            <span style={{ width: '38px', height: '38px', borderRadius: '50%', background: '#0F1B3D', color: '#fff', border: '2.5px solid var(--bg2)', marginLeft: '-11px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px', fontWeight: 800 }}>G</span>
          </div>
          <div className="vp-tx" style={{ fontSize: '13px', fontWeight: 700, color: 'var(--ink)', lineHeight: 1.35 }}>Admin, staff and guard<span style={{ display: 'block', fontWeight: 600, color: 'var(--muted)' }}>Each sees only what the job needs</span></div>
        </div>
      </div>
      <div className="vp-zz" aria-hidden="true">
        <div className="vp-zz-in">
          <IconSet />
          <IconSet />
        </div>
      </div>
      <div className="vp-stats">
        {recordNumbers.map((n) => (
          <div key={n.title} className="vp-stat">
            <div role="img" className="vp-count" style={css({ fontSize: '56px', fontWeight: 800, letterSpacing: '-.03em', color: 'var(--acc)', lineHeight: 1, '--to': n.val })} aria-label={n.big}>
              <span className="vp-cnum" aria-hidden="true" />
              <span aria-hidden="true">{n.suffix}</span>
            </div>
            <div className="vp-tx" style={{ marginTop: '14px', fontSize: '18px', fontWeight: 700 }}>{n.title}</div>
            <div className="vp-tx" style={{ marginTop: '6px', fontSize: '15px', lineHeight: 1.55, color: 'var(--body)' }}>{n.text}</div>
          </div>
        ))}
      </div>
      <div className="vp-for">
        <div className="vp-tx vp-for-eb">SET UP IN MINUTES FOR</div>
        <div className="vp-for-row">
          {organizations.map((o) => (
            <span key={o.label} className="vp-tx" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '14.5px', fontWeight: 800, color: 'var(--ink)' }}><span style={{ width: '10px', height: '10px', borderRadius: '3px', background: o.color }} />{o.label}</span>
          ))}
        </div>
      </div>
    </section>
  );
}
