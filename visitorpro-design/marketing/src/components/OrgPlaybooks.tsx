'use client';

import { useRef, useState } from 'react';

import { organizations } from '~/content/organizations';
import { css } from '~/lib/css';
import { prefersReducedMotion } from '~/lib/motion';

/** Nine cards, one per organization type. Picking one opens its playbook below them. */
export function OrgPlaybooks() {
  const [selected, setSelected] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);
  const org = organizations[selected]!;

  const open = (index: number) => {
    setSelected(index);
    const top = panelRef.current!.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.24;
    window.scrollTo({ top, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };

  return (
    <>
      <div className="vp-oz" role="group" aria-label="Organization types">
        <svg className="vp-oz-line vp-oz-dim" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M 50 0 L 23 10 L 77 20 L 23 30 L 77 40 L 23 50 L 77 60 L 23 70 L 77 80 L 23 90 L 50 100" fill="none" vectorEffect="non-scaling-stroke" />
        </svg>
        <svg className="vp-oz-line vp-oz-lit" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="vpOz" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#2456E8" />
              <stop offset=".55" stopColor="#7FA6FF" />
              <stop offset="1" stopColor="#5EE6A8" />
            </linearGradient>
          </defs>
          <path d="M 50 0 L 23 10 L 77 20 L 23 30 L 77 40 L 23 50 L 77 60 L 23 70 L 77 80 L 23 90 L 50 100" fill="none" stroke="url(#vpOz)" vectorEffect="non-scaling-stroke" />
        </svg>
        {organizations.map((o, i) => (
          <div key={o.label} className="vp-oz-cell" style={css({ '--s': i % 2 ? 1 : -1, '--oc': o.color, gridColumn: (i % 2) + 1, gridRow: `${i + 1} / span 2` })}>
            <span className="vp-oz-orb" aria-hidden="true" />
            <button className="vp-oz-card" onClick={() => open(i)} aria-pressed={i === selected}>
              <span className="vp-oz-top">
                <span className="vp-oz-ic">
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={o.icon} /></svg>
                </span>
                <span className="vp-oz-name vp-tx">{o.label}</span>
                <span className="vp-oz-num">0{i + 1} / 09</span>
              </span>
              <span className="vp-oz-tag vp-tx">{o.tagline}</span>
              <span className="vp-oz-chips vp-tx">
                <span>{o.scenarios[0]}</span>
                <span>{o.scenarios[1]}</span>
                <b>+{o.scenarios.length - 2} more</b>
              </span>
            </button>
          </div>
        ))}
      </div>
      <div ref={panelRef} style={{ marginTop: '12px', display: 'flex', flexWrap: 'wrap', borderRadius: '28px', border: '1px solid var(--line)', overflow: 'hidden', background: 'var(--surface)', boxShadow: '0 30px 60px -36px rgba(15,27,61,.3)' }}>
        <div style={{ flex: '1 1 320px', minWidth: 0, padding: '34px 34px', color: '#fff', background: org.color }}>
          <div className="vp-tx" style={{ fontSize: '13px', fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', opacity: '.9' }}>Playbook</div>
          <div className="vp-tx" style={{ marginTop: '6px', fontSize: '34px', fontWeight: 800, letterSpacing: '-.02em' }}>{org.label}</div>
          <div className="vp-tx" style={{ marginTop: '10px', fontSize: '16.5px', lineHeight: 1.55, fontWeight: 500 }}>{org.tagline}</div>
        </div>
        <div style={{ flex: '2 1 460px', minWidth: 0, padding: '32px 34px' }}>
          <div className="vp-tx" style={{ fontSize: '13px', fontWeight: 800, color: 'var(--muted)', letterSpacing: '.06em', textTransform: 'uppercase' }}>Visit scenarios</div>
          <div style={{ marginTop: '12px', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {org.scenarios.map((name) => (
              <span key={name} className="vp-tx" style={{ background: 'var(--bg2)', border: '1px solid var(--line)', borderRadius: '999px', padding: '8px 14px', fontSize: '14px', fontWeight: 700 }}>{name}</span>
            ))}
          </div>
          <div className="vp-tx" style={{ marginTop: '24px', fontSize: '13px', fontWeight: 800, color: 'var(--muted)', letterSpacing: '.06em', textTransform: 'uppercase' }}>House rules at the gate</div>
          <ul style={{ listStyle: 'none', margin: '12px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {org.rules.map((r) => (
              <li key={r.label} style={{ display: 'flex', justifyContent: 'space-between', gap: '16px', borderTop: '1px solid var(--tint2)', paddingTop: '10px', fontSize: '15px' }}>
                <span className="vp-tx" style={{ color: 'var(--muted)', fontWeight: 600 }}>{r.label}</span>
                <span className="vp-tx" style={{ fontWeight: 700, textAlign: 'right' }}>{r.value}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}
