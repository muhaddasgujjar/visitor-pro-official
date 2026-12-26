'use client';

import { useState, type CSSProperties } from 'react';

import { PassQr } from '~/components/PassQr';
import { howSteps, sampleVisitors } from '~/content/how';
import { useTicker } from '~/lib/useTicker';

const STEP_MS = 4500;

function RegisterScreen() {
  return (
    <>
      <div style={{ padding: '22px 18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ fontSize: '22px', fontWeight: 800 }}>Register visitor</div>
        <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--muted)' }}>Name</div>
        <div style={{ background: 'var(--surface)', border: '1.5px solid #2456E8', borderRadius: '14px', padding: '12px 14px', fontSize: '15px', fontWeight: 700 }}>Rina Sari</div>
        <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--muted)' }}>Phone</div>
        <div style={{ background: 'var(--surface)', border: '1px solid var(--line2)', borderRadius: '14px', padding: '12px 14px', fontSize: '15px', fontWeight: 600 }}>+92 300 1234567</div>
        <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--muted)' }}>Host and purpose</div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <span style={{ background: 'var(--tint)', color: 'var(--acc-d)', borderRadius: '999px', padding: '8px 14px', fontSize: '13px', fontWeight: 700 }}>Sara Qureshi</span>
          <span style={{ background: 'var(--tint)', color: 'var(--acc-d)', borderRadius: '999px', padding: '8px 14px', fontSize: '13px', fontWeight: 700 }}>Client meeting</span>
        </div>
        <div style={{ background: 'var(--surface)', border: '1px solid var(--line2)', borderRadius: '14px', padding: '12px 14px', fontSize: '13px', fontWeight: 700, display: 'flex', justifyContent: 'space-between' }}>
          <span>ID number</span>
          <span style={{ color: 'var(--muted)' }}>·····-·······-4821</span>
        </div>
        <div style={{ background: '#2456E8', color: '#fff', borderRadius: '16px', padding: '14px', textAlign: 'center', fontSize: '15px', fontWeight: 800, marginTop: '6px' }}>Issue gate pass</div>
      </div>
    </>
  );
}

function PassScreen() {
  return (
    <>
      <div style={{ padding: '22px 18px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
        <div style={{ alignSelf: 'stretch', background: 'var(--ok-bg)', borderRadius: '14px', padding: '10px 12px', fontSize: '12px', fontWeight: 700, color: 'var(--ok)' }}>Sent to the visitor on WhatsApp</div>
        <div style={{ width: '100%', background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: '24px', padding: '20px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
          <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--muted)', letterSpacing: '.06em' }}>GATE PASS · VP-2041</div>
          <PassQr size={176} />
          <div style={{ fontSize: '19px', fontWeight: 800 }}>Rina Sari</div>
          <div style={{ fontSize: '13px', color: 'var(--muted)', fontWeight: 600, textAlign: 'center' }}>Valid today 2:00 PM to 6:00 PM<br />Host: Sara Qureshi</div>
          <div style={{ background: 'var(--tint)', borderRadius: '12px', padding: '8px 16px', fontSize: '15px', fontWeight: 800, color: 'var(--acc-d)', letterSpacing: '.2em' }}>4 8 2 9 1 7</div>
        </div>
        <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--muted)' }}>One-time code as backup</div>
      </div>
    </>
  );
}

function ScanScreen() {
  return (
    <>
      <div style={{ position: 'absolute', inset: 0, background: '#0F1B3D', color: '#fff' }}>
        <div style={{ textAlign: 'center', paddingTop: '30px', fontSize: '17px', fontWeight: 800 }}>Scan gate pass</div>
        <div style={{ position: 'absolute', left: '44px', right: '44px', top: '100px', height: '210px', borderRadius: '20px', background: 'rgba(255,255,255,.05)', border: '2px solid #5EE6A8' }}><div className="vp-scanline" /></div>
        <div style={{ position: 'absolute', left: '16px', right: '16px', bottom: '16px', background: 'var(--surface)', color: 'var(--ink)', borderRadius: '22px', padding: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: 800, color: 'var(--ok)' }}><span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#1F9B73' }} />VALID PASS</div>
          <div style={{ marginTop: '6px', fontSize: '19px', fontWeight: 800 }}>Rina Sari</div>
          <div style={{ fontSize: '13px', color: 'var(--muted)', fontWeight: 600 }}>Client meeting · Host: Sara Qureshi</div>
          <div style={{ marginTop: '12px', background: '#2456E8', color: '#fff', borderRadius: '14px', padding: '13px', textAlign: 'center', fontSize: '15px', fontWeight: 800 }}>Check in</div>
        </div>
      </div>
    </>
  );
}

function VisitorsScreen() {
  return (
    <>
      <div style={{ padding: '22px 18px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ fontSize: '22px', fontWeight: 800 }}>Visitors</div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <span style={{ background: '#2456E8', color: '#fff', borderRadius: '999px', padding: '6px 12px', fontSize: '12px', fontWeight: 700 }}>On site 3</span>
          <span style={{ background: 'var(--surface)', border: '1px solid var(--line2)', borderRadius: '999px', padding: '6px 12px', fontSize: '12px', fontWeight: 700 }}>Left 1</span>
          <span style={{ background: 'var(--bad-bg)', color: 'var(--bad)', borderRadius: '999px', padding: '6px 12px', fontSize: '12px', fontWeight: 700 }}>Overstay 1</span>
        </div>
        {sampleVisitors.map((v) => (
          <div key={v.name} style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: '16px', padding: '11px 12px', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ width: '34px', height: '34px', borderRadius: '50%', background: v.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', fontWeight: 800 }}>{v.ini}</span>
            <span style={{ flex: 1, minWidth: 0, fontSize: '14px', fontWeight: 800 }}>{v.name}<span style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--muted)' }}>{v.sub}</span></span>
            <span style={{ borderRadius: '999px', padding: '5px 10px', fontSize: '11px', fontWeight: 800, background: v.tagBg, color: v.tagFg }}>{v.tag}</span>
          </div>
        ))}
      </div>
    </>
  );
}

const SCREENS = [RegisterScreen, PassScreen, ScanScreen, VisitorsScreen];

const stepStyle = (on: boolean): CSSProperties => ({
  display: 'flex',
  gap: '18px',
  alignItems: 'flex-start',
  width: '100%',
  textAlign: 'left',
  borderRadius: '24px',
  padding: '22px 24px',
  boxSizing: 'border-box',
  border: `1.5px solid ${on ? '#2456E8' : 'var(--line)'}`,
  background: on ? 'var(--sel)' : 'var(--soft)',
  boxShadow: on ? '0 18px 36px -22px rgba(36,86,232,.5)' : 'none',
});

const numberStyle = (on: boolean): CSSProperties => ({
  flex: 'none',
  width: '40px',
  height: '40px',
  borderRadius: '50%',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: '17px',
  fontWeight: 700,
  background: on ? '#fff' : 'rgba(255,255,255,.16)',
  color: on ? '#2456E8' : '#fff',
});

/** The four steps next to a phone. It moves on by itself until the visitor picks a step. */
export function HowDemo() {
  const [picked, setPicked] = useState<number | null>(null);
  const ticks = useTicker(STEP_MS, picked === null);
  const current = picked ?? ticks % howSteps.length;
  const Screen = SCREENS[current]!;

  return (
    <div style={{ marginTop: '48px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '48px' }}>
      <ol style={{ flex: '1 1 420px', minWidth: 0, listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {howSteps.map((step, i) => (
          <li key={step.title}>
            <button className="vp-pick" onClick={() => setPicked(i)} aria-pressed={i === current} style={stepStyle(i === current)}>
              <span style={numberStyle(i === current)}>{i + 1}</span>
              <span style={{ display: 'block', textAlign: 'left' }}>
                <span className="vp-tx" style={{ display: 'block', fontSize: '20px', fontWeight: 800, color: 'var(--ink)' }}>{step.title}</span>
                <span className="vp-tx" style={{ display: 'block', marginTop: '6px', fontSize: '16px', lineHeight: 1.55, color: 'var(--body)', fontWeight: 500 }}>{step.text}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
      <div style={{ flex: '1 1 320px', minWidth: 0, display: 'flex', justifyContent: 'center' }}>
        <div className="vp-lite vp-phonef" style={{ width: '290px', height: '580px', background: '#0F1B3D', borderRadius: '42px', padding: '10px', boxShadow: '0 40px 70px -30px rgba(15,27,61,.55)', boxSizing: 'border-box' }}>
          <div style={{ position: 'relative', width: '100%', height: '100%', borderRadius: '33px', overflow: 'hidden', background: 'var(--bg2)' }}>
            <Screen />
          </div>
        </div>
      </div>
    </div>
  );
}
