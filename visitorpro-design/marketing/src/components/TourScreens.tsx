'use client';

import { PassQr } from '~/components/PassQr';
import { equipmentItems, homeRecent, homeTiles, registerRows, requests, rollCallNames, scanStates } from '~/content/tour';
import { useTicker } from '~/lib/useTicker';

/** How many people are marked safe on the roll call screen, one value after the other. */
const SAFE_COUNTS = [2, 3, 4, 3];

function HomeScreen() {
  return (
    <>
      <div className="vp-scr" style={{ position: 'absolute', inset: 0, padding: '30px 16px 66px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '10px', overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: '999px', padding: '5px 12px 5px 5px', fontSize: '12px', fontWeight: 700 }}><span style={{ width: '24px', height: '24px', borderRadius: '8px', background: '#2456E8', color: '#fff', fontSize: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>CT</span>Crescent Tech Park</div>
          <span style={{ position: 'relative', width: '32px', height: '32px', borderRadius: '50%', background: 'var(--surface)', border: '1px solid var(--line)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0F1B3D" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9a6 6 0 1112 0c0 6 2.5 7 2.5 7h-17S6 15 6 9zM10 20a2 2 0 004 0" /></svg>
            <span style={{ position: 'absolute', top: '5px', right: '6px', width: '8px', height: '8px', borderRadius: '50%', background: '#B42318', border: '1.5px solid #fff' }} />
          </span>
        </div>
        <div style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 600, lineHeight: 1.2 }}>Good morning<br /><span style={{ fontSize: '20px', color: 'var(--ink)', fontWeight: 800 }}>Hamza Ali</span></div>
        <div style={{ background: '#2456E8', borderRadius: '20px', padding: '14px 16px', color: '#fff' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}><span className="vp-dot" style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#5EE6A8' }} />Main Gate · live</div>
          <div style={{ marginTop: '4px', display: 'flex', alignItems: 'baseline', gap: '8px' }}>
            <span style={{ fontSize: '40px', fontWeight: 800, lineHeight: 1 }}>3</span>
            <span style={{ fontSize: '13px', fontWeight: 600 }}>visitors on site</span>
          </div>
          <div style={{ marginTop: '10px', height: '6px', borderRadius: '6px', background: 'rgba(255,255,255,.3)' }}>
            <div style={{ height: '6px', borderRadius: '6px', background: 'var(--surface)', width: '8%' }} />
          </div>
          <div style={{ marginTop: '8px', display: 'flex', justifyContent: 'space-between', fontSize: '10px', fontWeight: 600 }}>
            <span>1 expected</span>
            <span>1 left today</span>
            <span>Cap 40</span>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,minmax(0,1fr))', gap: '6px' }}>
          {homeTiles.map((t) => (
            <div key={t.label} style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: '14px', padding: '8px 2px', textAlign: 'center', fontSize: '9.5px', fontWeight: 700 }}><div style={{ width: '26px', height: '26px', margin: '0 auto 4px', borderRadius: '9px', background: t.bg }} />{t.label}</div>
          ))}
        </div>
        <div style={{ background: 'var(--warn-bg)', border: '1px solid #F5DDA6', borderRadius: '16px', padding: '10px 12px', fontSize: '12px', fontWeight: 700 }}>3 visitor requests<div style={{ fontSize: '10.5px', fontWeight: 600, color: 'var(--warn)' }}>Waiting for approval</div></div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 800 }}>Recent<span style={{ color: 'var(--acc)', fontWeight: 700 }}>See all</span></div>
        {homeRecent.map((r) => (
          <div key={r.name} style={{ display: 'flex', alignItems: 'center', gap: '9px', background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: '13px', padding: '7px 9px' }}>
            <span style={{ width: '26px', height: '26px', borderRadius: '50%', background: r.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px', fontWeight: 800, flex: 'none' }}>{r.ini}</span>
            <span style={{ fontSize: '12px', fontWeight: 800, flex: 1, minWidth: 0 }}>{r.name}<span style={{ display: 'block', fontSize: '10px', fontWeight: 600, color: 'var(--muted)' }}>{r.sub}</span></span>
            <span style={{ fontSize: '9.5px', fontWeight: 800, borderRadius: '999px', padding: '3px 8px', background: r.tagBg, color: r.tagFg }}>{r.tag}</span>
          </div>
        ))}
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '56px', background: 'var(--surface)', borderTop: '1px solid var(--line)', display: 'flex', justifyContent: 'space-around', alignItems: 'center', padding: '0 8px' }}>
        <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px', fontSize: '9px', fontWeight: 800, color: 'var(--acc)' }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 11l8-7 8 7v9H4z" /></svg>Home</span>
        <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px', fontSize: '9px', fontWeight: 700, color: 'var(--muted)' }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3M4 12h16" />
          </svg>Scan</span>
        <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px', fontSize: '9px', fontWeight: 700, color: 'var(--muted)' }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="9" cy="8" r="3.2" />
            <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 5a3 3 0 010 6M21 20c0-2.6-1.6-4.8-4-5.6" />
          </svg>Visitors</span>
        <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px', fontSize: '9px', fontWeight: 700, color: 'var(--muted)' }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="6" width="18" height="12" rx="2.5" />
            <path d="M9 6v12" />
          </svg>Passes</span>
      </div>
    </>
  );
}

function ScanScreen() {
  return (
    <>
      <div className="vp-scr" style={{ position: 'absolute', inset: 0, background: '#0F1B3D', color: '#fff', padding: '0 16px' }}>
        <div style={{ textAlign: 'center', paddingTop: '28px', fontSize: '17px', fontWeight: 800 }}>Scan gate pass</div>
        <div style={{ position: 'absolute', left: '44px', right: '44px', top: '92px', height: '180px', borderRadius: '20px', background: 'rgba(255,255,255,.05)', border: '2px solid #5EE6A8' }}><div className="vp-scanline" /></div>
        <div style={{ position: 'absolute', left: '16px', right: '16px', top: '286px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {scanStates.map((r) => (
            <div key={r.label} style={{ background: 'rgba(255,255,255,.08)', borderRadius: '14px', padding: '10px 12px', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px', fontWeight: 700 }}><span style={{ width: '10px', height: '10px', borderRadius: '50%', background: r.dot }} />{r.label}<span style={{ marginLeft: 'auto', fontSize: '11px', fontWeight: 600, color: '#C9D4F2' }}>{r.note}</span></div>
          ))}
        </div>
        <div style={{ position: 'absolute', left: '16px', right: '16px', bottom: '16px', background: 'var(--surface)', color: 'var(--ink)', borderRadius: '14px', padding: '13px', textAlign: 'center', fontSize: '14px', fontWeight: 800 }}>Enter code manually</div>
      </div>
    </>
  );
}

function RegisterScreen() {
  return (
    <>
      <div className="vp-scr" style={{ padding: '22px 18px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ fontSize: '22px', fontWeight: 800 }}>New visitor</div>
        <div style={{ display: 'flex', gap: '6px' }}>
          <span style={{ flex: 1, textAlign: 'center', background: '#2456E8', color: '#fff', borderRadius: '12px', padding: '9px', fontSize: '13px', fontWeight: 800 }}>Walk-in</span>
          <span style={{ flex: 1, textAlign: 'center', background: 'var(--surface)', border: '1px solid var(--line2)', borderRadius: '12px', padding: '9px', fontSize: '13px', fontWeight: 800 }}>Pre-book</span>
        </div>
        {registerRows.map((r) => (
          <div key={r.k} style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: '14px', padding: '11px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px', fontWeight: 700 }}>
            <span style={{ color: 'var(--muted)' }}>{r.k}</span>
            <span>{r.v}</span>
          </div>
        ))}
        <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--muted)', marginTop: '2px' }}>Send the invite by</div>
        <div style={{ display: 'flex', gap: '6px' }}>
          <span style={{ background: 'var(--ok-bg)', color: 'var(--ok)', borderRadius: '999px', padding: '7px 12px', fontSize: '12px', fontWeight: 800 }}>WhatsApp</span>
          <span style={{ background: 'var(--surface)', border: '1px solid var(--line2)', borderRadius: '999px', padding: '7px 12px', fontSize: '12px', fontWeight: 800 }}>SMS</span>
          <span style={{ background: 'var(--surface)', border: '1px solid var(--line2)', borderRadius: '999px', padding: '7px 12px', fontSize: '12px', fontWeight: 800 }}>Email</span>
        </div>
        <div style={{ background: '#2456E8', color: '#fff', borderRadius: '16px', padding: '14px', textAlign: 'center', fontSize: '15px', fontWeight: 800, marginTop: '6px' }}>Issue pass</div>
      </div>
    </>
  );
}

function PassesScreen() {
  return (
    <>
      <div className="vp-scr" style={{ padding: '22px 18px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ fontSize: '22px', fontWeight: 800 }}>Passes</div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <span style={{ background: '#2456E8', color: '#fff', borderRadius: '999px', padding: '6px 12px', fontSize: '12px', fontWeight: 700 }}>Active</span>
          <span style={{ background: 'var(--surface)', border: '1px solid var(--line2)', borderRadius: '999px', padding: '6px 12px', fontSize: '12px', fontWeight: 700 }}>Used</span>
          <span style={{ background: 'var(--surface)', border: '1px solid var(--line2)', borderRadius: '999px', padding: '6px 12px', fontSize: '12px', fontWeight: 700 }}>Expired</span>
          <span style={{ background: 'var(--surface)', border: '1px solid var(--line2)', borderRadius: '999px', padding: '6px 12px', fontSize: '12px', fontWeight: 700 }}>Revoked</span>
        </div>
        <div style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: '22px', padding: '16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
          <PassQr size={130} />
          <div style={{ fontSize: '16px', fontWeight: 800 }}>VP-2041 · Rina Sari</div>
          <div style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 600 }}>Active · valid until 6:00 PM</div>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <span style={{ flex: 1, textAlign: 'center', background: 'var(--tint)', color: 'var(--acc-d)', borderRadius: '14px', padding: '12px', fontSize: '13px', fontWeight: 800 }}>Resend</span>
          <span style={{ flex: 1, textAlign: 'center', background: 'var(--bad-bg)', color: 'var(--bad)', borderRadius: '14px', padding: '12px', fontSize: '13px', fontWeight: 800 }}>Revoke</span>
        </div>
      </div>
    </>
  );
}

function RequestsScreen() {
  return (
    <>
      <div className="vp-scr" style={{ padding: '22px 18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ fontSize: '22px', fontWeight: 800 }}>Requests</div>
        {requests.map((r) => (
          <div key={r.name} style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: '20px', padding: '14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ fontSize: '16px', fontWeight: 800 }}>{r.name}<span style={{ display: 'block', fontSize: '12px', color: 'var(--muted)', fontWeight: 600 }}>{r.sub}</span></div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <span style={{ flex: 1, textAlign: 'center', background: '#2456E8', color: '#fff', borderRadius: '12px', padding: '11px', fontSize: '13px', fontWeight: 800 }}>Approve</span>
              <span style={{ flex: 1, textAlign: 'center', background: 'var(--surface)', border: '1px solid var(--line2)', borderRadius: '12px', padding: '11px', fontSize: '13px', fontWeight: 800 }}>Decline</span>
            </div>
          </div>
        ))}
        <div style={{ background: 'var(--warn-bg)', borderRadius: '14px', padding: '11px 12px', fontSize: '12px', fontWeight: 700, color: 'var(--warn)' }}>A decline needs a reason. The visitor and the gate are told.</div>
      </div>
    </>
  );
}

function EquipmentScreen() {
  return (
    <>
      <div className="vp-scr" style={{ padding: '22px 18px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ fontSize: '22px', fontWeight: 800 }}>Equipment pass</div>
        <div style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: '16px', padding: '12px 14px', fontSize: '13px', fontWeight: 700, display: 'flex', justifyContent: 'space-between' }}>
          <span>LEC-2231 · Hiace</span>
          <span style={{ color: 'var(--warn)' }}>Out on site</span>
        </div>
        {equipmentItems.map((i) => (
          <div key={i.name} style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: '14px', padding: '10px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '14px', fontWeight: 700 }}>
            <span>{i.name}</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--muted)' }}>out {i.out}<span style={{ background: i.bg, color: i.fg, borderRadius: '999px', padding: '4px 10px', fontWeight: 800 }}>back {i.back}</span></span>
          </div>
        ))}
        <div style={{ background: 'var(--bad-bg)', borderRadius: '14px', padding: '11px 12px', fontSize: '12px', fontWeight: 700, color: 'var(--bad)' }}>2 cables missing. Add a note to mark this pass as Issue. The admin is alerted.</div>
        <div style={{ background: '#2456E8', color: '#fff', borderRadius: '16px', padding: '14px', textAlign: 'center', fontSize: '15px', fontWeight: 800 }}>Close return check</div>
      </div>
    </>
  );
}

function RollCallScreen() {
  const safeCount = SAFE_COUNTS[useTicker(3000) % SAFE_COUNTS.length]!;

  return (
    <>
      <div className="vp-scr" style={{ padding: '22px 18px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ background: 'var(--bad-bg)', border: '1px solid #F5B9B3', borderRadius: '20px', padding: '14px' }}>
          <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--bad)', letterSpacing: '.06em' }}>EMERGENCY ROLL CALL</div>
          <div style={{ marginTop: '4px', fontSize: '30px', fontWeight: 800, color: 'var(--bad)', lineHeight: 1 }}>{safeCount}{' '}<span style={{ fontSize: '14px', fontWeight: 700 }}>of 5 marked safe</span></div>
        </div>
        {rollCallNames.map((name, i) => (
          <div key={name} style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: '14px', padding: '10px 12px', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '14px', fontWeight: 700 }}>
            <span style={{ flex: 1 }}>{name}</span>
            <span style={{ borderRadius: '999px', padding: '5px 11px', fontSize: '11px', fontWeight: 800, background: i < safeCount ? 'var(--ok-bg)' : 'var(--warn-bg)', color: i < safeCount ? 'var(--ok)' : 'var(--warn)' }}>{i < safeCount ? 'Safe' : 'Not yet'}</span>
          </div>
        ))}
        <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--muted)' }}>Works offline from the last synced list. Export it when you need to.</div>
      </div>
    </>
  );
}

/** One phone screen per tour step, in the order of `tourSteps`. */
export const TOUR_SCREENS = [HomeScreen, ScanScreen, RegisterScreen, PassesScreen, RequestsScreen, EquipmentScreen, RollCallScreen];
