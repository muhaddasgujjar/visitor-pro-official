import type { CSSProperties, ReactNode } from 'react';

import { sampleQrPath } from '~/content/qr';
import { css } from '~/lib/css';

const INK = '#0F1B3D';
const MUTED = '#55627F';
const BLUE = '#2456E8';

const TAGS = {
  Safe: ['#DDF5EA', '#066146'],
  Pending: ['#FFF1D6', '#8A4B00'],
  'On site': ['#DDF5EA', '#066146'],
  Left: ['#E3E9F6', MUTED],
  Expected: ['#E6EDFF', '#1B3FB8'],
  Overstay: ['#FDE8E6', '#B42318'],
} as const;

const text = (size: number, weight: number, color: string = INK): CSSProperties => ({ fontSize: `${size}px`, fontWeight: weight, color });

/** A tiny app screen: the speaker line, then its content in a column. */
function MiniScreen({ children }: { children: ReactNode }) {
  return (
    <div style={{ width: '100%', height: '100%', boxSizing: 'border-box', background: '#F3F6FD', borderRadius: '25px', overflow: 'hidden', padding: '12px 10px', display: 'flex', flexDirection: 'column', gap: '7px', fontFamily: 'var(--font-jakarta),sans-serif', color: INK }}>
      <div style={{ width: '46px', height: '4px', borderRadius: '3px', background: INK, alignSelf: 'center', marginBottom: '2px' }} />
      {children}
    </div>
  );
}

const Title = ({ children }: { children: ReactNode }) => <div style={text(11, 800)}>{children}</div>;

const MainButton = ({ children }: { children: ReactNode }) => (
  <div style={{ background: BLUE, color: '#fff', borderRadius: '11px', padding: '8px', textAlign: 'center', fontSize: '9.5px', fontWeight: 800, marginTop: 'auto' }}>{children}</div>
);

function PersonRow({ name, sub, tag }: { name: string; sub: string; tag: keyof typeof TAGS }) {
  const [background, color] = TAGS[tag];
  return (
    <div style={{ background: '#fff', border: '1px solid #E3E9F6', borderRadius: '10px', padding: '6px 8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <div>
        <div style={text(9, 700)}>{name}</div>
        <div style={text(7.5, 600, MUTED)}>{sub}</div>
      </div>
      <span style={{ background, color, borderRadius: '99px', padding: '2px 7px', fontSize: '7.5px', fontWeight: 700 }}>{tag}</span>
    </div>
  );
}

function CountCard({ color, label, count, unit, percent, bar }: { color: string; label?: string; count: number; unit: string; percent: number; bar: string }) {
  return (
    <div style={{ background: color, borderRadius: '14px', padding: '10px', color: '#fff' }}>
      {label && <div style={{ fontSize: '7.5px', fontWeight: 700, opacity: 0.85 }}>{label}</div>}
      <div style={{ fontSize: '24px', fontWeight: 800, lineHeight: 1.1 }}>
        {count} <span style={{ fontSize: '9px', fontWeight: 600 }}>{unit}</span>
      </div>
      <div style={{ height: '4px', borderRadius: '3px', background: 'rgba(255,255,255,.3)', marginTop: '6px' }}>
        <i style={{ display: 'block', width: `${percent}%`, height: '4px', borderRadius: '3px', background: bar }} />
      </div>
    </div>
  );
}

const RollCall = () => (
  <MiniScreen>
    <Title>Emergency roll call</Title>
    <CountCard color="#B42318" count={12} unit="of 14 accounted" percent={86} bar="#5EE6A8" />
    <PersonRow name="Rina Sari" sub="Assembly point A" tag="Safe" />
    <PersonRow name="Bilal Ahmed" sub="Assembly point A" tag="Safe" />
    <PersonRow name="Usman Raza" sub="Not yet marked" tag="Pending" />
    <MainButton>End roll call</MainButton>
  </MiniScreen>
);

const REQUESTS = [
  ['Sana Iqbal', 'Vendor visit · Host Hira'],
  ['Usman Raza', 'Contractor · Dock 2'],
  ['Areeba Khan', 'Interview · HR desk'],
];

const Requests = () => (
  <MiniScreen>
    <Title>Requests</Title>
    {REQUESTS.map(([name, sub]) => (
      <div key={name} style={{ background: '#fff', border: '1px solid #E3E9F6', borderRadius: '11px', padding: '7px 8px' }}>
        <div style={text(9, 700)}>{name}</div>
        <div style={text(7.5, 600, MUTED)}>{sub}</div>
        <div style={{ display: 'flex', gap: '5px', marginTop: '5px' }}>
          <span style={{ flex: 1, textAlign: 'center', background: BLUE, color: '#fff', borderRadius: '8px', padding: '5px', fontSize: '7.5px', fontWeight: 800 }}>Approve</span>
          <span style={{ flex: 1, textAlign: 'center', background: '#FDE8E6', color: '#B42318', borderRadius: '8px', padding: '5px', fontSize: '7.5px', fontWeight: 800 }}>Decline</span>
        </div>
      </div>
    ))}
    <div style={{ background: '#FFF1D6', borderRadius: '10px', padding: '6px 8px' }}>
      <div style={text(7.5, 700, '#8A4B00')}>Soonest first</div>
    </div>
  </MiniScreen>
);

const FIELDS = [
  ['Name', 'Rina Sari'],
  ['Phone', '+92 300 1234567'],
  ['Host', 'Hira Farooq'],
  ['Purpose', 'Client meeting'],
];

const Register = () => (
  <MiniScreen>
    <Title>Register visitor</Title>
    {FIELDS.map(([label, value]) => (
      <div key={label} style={{ background: '#fff', border: '1px solid #D5DDF0', borderRadius: '9px', padding: '5px 8px' }}>
        <div style={text(6.5, 700, MUTED)}>{label}</div>
        <div style={text(9, 700)}>{value}</div>
      </div>
    ))}
    <div style={{ display: 'flex', gap: '5px' }}>
      <span style={{ flex: 1, textAlign: 'center', background: BLUE, color: '#fff', borderRadius: '9px', padding: '6px', fontSize: '8px', fontWeight: 700 }}>Take photo</span>
      <span style={{ flex: 1, textAlign: 'center', background: '#fff', border: '1px solid #D5DDF0', borderRadius: '9px', padding: '6px', fontSize: '8px', fontWeight: 700 }}>Scan ID</span>
    </div>
    <MainButton>Check in</MainButton>
  </MiniScreen>
);

const GatePass = () => (
  <MiniScreen>
    <div style={{ background: '#fff', border: '1px solid #E3E9F6', borderRadius: '14px', padding: '10px', textAlign: 'center' }}>
      <div style={text(7.5, 700, MUTED)}>GATE PASS · VP-2041</div>
      <svg viewBox="-1.5 -1.5 32 32" width="108" height="108" shapeRendering="crispEdges" style={{ display: 'block', margin: '6px auto' }}>
        <path fill={INK} d={sampleQrPath} />
      </svg>
      <div style={text(11, 800)}>Rina Sari</div>
      <div style={text(7, 600, MUTED)}>Valid today 2:00 PM to 6:00 PM</div>
    </div>
    <div style={{ background: '#DDF5EA', borderRadius: '10px', padding: '6px 8px', fontSize: '8px', fontWeight: 700, color: '#066146' }}>Sent to the visitor on WhatsApp</div>
    <MainButton>Issue pass</MainButton>
  </MiniScreen>
);

const Scan = () => (
  <MiniScreen>
    <Title>Scan gate pass</Title>
    <div style={{ position: 'relative', flex: 1, maxHeight: '150px', background: INK, borderRadius: '14px', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', inset: '18px', border: '2px solid #5EE6A8', borderRadius: '12px', opacity: 0.9 }} />
      <div className="vp-scanline" style={{ left: '14%', right: '14%' }} />
    </div>
    <div style={{ background: '#DDF5EA', borderRadius: '12px', padding: '8px', display: 'flex', gap: '7px', alignItems: 'center' }}>
      <i style={{ width: '20px', height: '20px', borderRadius: '50%', background: '#1F9B73', color: '#fff', fontStyle: 'normal', fontSize: '11px', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✓</i>
      <div>
        <div style={text(9.5, 800, '#066146')}>Pass verified</div>
        <div style={text(7.5, 600, '#066146')}>Rina Sari · Client meeting</div>
      </div>
    </div>
    <MainButton>Check in</MainButton>
  </MiniScreen>
);

const Visitors = () => (
  <MiniScreen>
    <Title>Visitors</Title>
    <div style={{ display: 'flex', gap: '4px' }}>
      {['All', 'On site', 'Expected'].map((label, i) => (
        <span key={label} style={{ background: i ? '#fff' : BLUE, color: i ? MUTED : '#fff', borderRadius: '99px', padding: '2px 7px', fontSize: '7.5px', fontWeight: 700 }}>
          {label}
        </span>
      ))}
    </div>
    <PersonRow name="Rina Sari" sub="Client meeting" tag="On site" />
    <PersonRow name="Bilal Ahmed" sub="Delivery" tag="On site" />
    <PersonRow name="Hira Farooq" sub="Interview" tag="Left" />
    <PersonRow name="Sana Iqbal" sub="Vendor visit" tag="Expected" />
    <PersonRow name="Usman Raza" sub="Contractor" tag="Overstay" />
  </MiniScreen>
);

const TILES = [
  ['Scan in', '#E6EDFF'],
  ['Register', '#DDF5EA'],
  ['Pre-book', '#FFF1D6'],
  ['Passes', '#FDE8E6'],
];

const Home = () => (
  <MiniScreen>
    <div style={text(7.5, 600, MUTED)}>Good morning</div>
    <div style={text(13, 800)}>Hamza Ali</div>
    <CountCard color={BLUE} label="Main Gate · live" count={3} unit="visitors on site" percent={8} bar="#fff" />
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: '5px' }}>
      {TILES.map(([label, color]) => (
        <div key={label} style={{ background: '#fff', border: '1px solid #E3E9F6', borderRadius: '9px', padding: '6px 2px', textAlign: 'center', fontSize: '6.5px', fontWeight: 700 }}>
          <i style={{ display: 'block', width: '16px', height: '16px', borderRadius: '5px', background: color, margin: '0 auto 3px' }} />
          {label}
        </div>
      ))}
    </div>
    <div style={{ background: '#FFF1D6', borderRadius: '10px', padding: '6px 8px' }}>
      <div style={text(8, 800, '#8A4B00')}>3 visitor requests</div>
      <div style={text(7, 600, '#8A4B00')}>Waiting for approval</div>
    </div>
    <div style={text(8, 800)}>Recent</div>
    <PersonRow name="Hira Farooq" sub="Left 1:48 PM" tag="Left" />
    <PersonRow name="Bilal Ahmed" sub="In 1:10 PM" tag="On site" />
  </MiniScreen>
);

/** The phones around the middle one, back to front. The class sets the place in the fan. */
const SIDES = [
  ['l3', RollCall],
  ['r3', Requests],
  ['l2', Register],
  ['r2', GatePass],
  ['l1', Scan],
  ['r1', Visitors],
] as const;

/** Clouds at the end: left, width, height, drift time, bottom. */
const CLOUDS = [
  ['-8%', '46vw', '24vh', '22s', '-6vh'],
  ['18%', '38vw', '22vh', '17s', '-3vh'],
  ['40%', '50vw', '26vh', '25s', '-8vh'],
  ['62%', '40vw', '22vh', '19s', '-4vh'],
  ['84%', '48vw', '25vh', '23s', '-7vh'],
  ['104%', '38vw', '22vh', '16s', '-3vh'],
] as const;

/** A fan of phones. On scroll the middle one grows into a full-screen panel, then dissolves into clouds. */
export function PhoneShowcase() {
  return (
    <div className="vp-xp" aria-hidden="true">
      <div className="vp-xp-stage" id="vp-stage">
        <div className="vp-xp-halo">
          <u />
          <i />
          <i />
          <i />
        </div>
        <div className="vp-xp-chips">
          <span className="k1">
            <i style={{ background: '#1F9B73' }} />
            Pass verified
          </span>
          <span className="k2">
            <i style={{ background: '#E09A1A' }} />3 visitor requests
          </span>
          <span className="k3">
            <i style={{ background: BLUE }} />
            On site
          </span>
        </div>
        {SIDES.map(([place, Screen]) => (
          <div key={place} className={`vp-xp-side vp-lite ${place}`}>
            <div className="vp-xp-sscr">
              <Screen />
            </div>
          </div>
        ))}
        <div className="vp-xp-phone">
          <div className="vp-xp-screen vp-lite">
            <Home />
          </div>
          <div className="vp-xp-fill" />
        </div>
        <div className="vp-xp-clouds">
          {CLOUDS.map(([x, w, h, d, b]) => (
            <i key={x} style={css({ '--x': x, '--w': w, '--h': h, '--d': d, '--b': b })} />
          ))}
        </div>
      </div>
    </div>
  );
}
