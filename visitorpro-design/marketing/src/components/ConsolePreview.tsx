'use client';

import { useState, type CSSProperties } from 'react';

import { dashStats, deskRows, filters, hourBars, logRows, repStats, tableRows, trafficBars } from '~/content/console';

const filterStyle = (on: boolean): CSSProperties => ({
  borderRadius: '999px',
  padding: '8px 16px',
  fontSize: '13px',
  fontWeight: 800,
  ...(on ? { background: '#2456E8', color: '#fff' } : { background: 'var(--surface)', border: '1px solid var(--line2)', color: 'var(--ink)' }),
});

const navStyle = (on: boolean): CSSProperties => ({
  width: '100%',
  textAlign: 'left',
  minHeight: '44px',
  borderRadius: '12px',
  padding: '0 12px',
  fontSize: '14.5px',
  fontWeight: 800,
  border: 'none',
  color: on ? '#fff' : '#0F1B3D',
  background: on ? '#2456E8' : 'transparent',
});

function DashboardView() {
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ fontSize: '26px', fontWeight: 800 }}>Dashboard</div>
        <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--ok)', background: 'var(--ok-bg)', borderRadius: '999px', padding: '6px 12px' }}>Live</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(130px,100%),1fr))', gap: '12px' }}>
        {dashStats.map((s) => (
          <div key={s.label} className="vp-gl" style={{ background: 'var(--bg2)', border: '1px solid var(--line)', borderRadius: '18px', padding: '14px 16px' }}>
            <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--muted)' }}>{s.label}</div>
            <div style={{ fontSize: '30px', fontWeight: 800, color: s.color }}>{s.value}</div>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '18px' }}>
        <div className="vp-gl" style={{ flex: '1 1 300px', minWidth: 0, border: '1px solid var(--line)', borderRadius: '18px', padding: '16px' }}>
          <div style={{ fontSize: '15px', fontWeight: 800, marginBottom: '8px' }}>Visitor log</div>
          {logRows.map((r) => (
            <div key={r.name} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '9px 0', borderTop: '1px solid var(--tint2)', fontSize: '14px', fontWeight: 700 }}>
              <span style={{ flex: 1, minWidth: 0 }}>{r.name}<span style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--muted)' }}>{r.sub}</span></span>
              <span style={{ borderRadius: '999px', padding: '4px 10px', fontSize: '11px', fontWeight: 800, background: r.bg, color: r.fg }}>{r.tag}</span>
            </div>
          ))}
        </div>
        <div className="vp-gl" style={{ flex: '1 1 220px', minWidth: 0, border: '1px solid var(--line)', borderRadius: '18px', padding: '16px' }}>
          <div style={{ fontSize: '15px', fontWeight: 800 }}>Visitors by hour</div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: '8px', height: '150px', marginTop: '14px' }}>
            {hourBars.map((b) => (
              <div key={b.label} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', justifyContent: 'flex-end', height: '100%' }}>
                <div className="vp-bar" style={{ width: '100%', borderRadius: '6px 6px 2px 2px', background: b.color, height: `${b.h}px`, animationDelay: b.delay }} />
                <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--muted)' }}>{b.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

function VisitorsView() {
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ fontSize: '26px', fontWeight: 800 }}>Visitors</div>
        <span style={{ background: '#2456E8', color: '#fff', borderRadius: '12px', padding: '10px 16px', fontSize: '13px', fontWeight: 800 }}>Export CSV</span>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
        {filters.map((label, i) => (
          <span key={label} style={filterStyle(i === 0)}>{label}</span>
        ))}
      </div>
      <div style={{ overflowX: 'auto', border: '1px solid var(--line)', borderRadius: '18px' }}>
        <div style={{ minWidth: '560px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr 1.2fr .8fr', gap: '12px', padding: '12px 16px', background: 'var(--bg2)', fontSize: '12px', fontWeight: 800, color: 'var(--muted)' }}>
            <span>Visitor</span>
            <span>Host</span>
            <span>ID number</span>
            <span>Status</span>
          </div>
          {tableRows.map((r) => (
            <div key={r.name} style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr 1.2fr .8fr', gap: '12px', padding: '13px 16px', borderTop: '1px solid var(--tint2)', fontSize: '14px', fontWeight: 700, alignItems: 'center' }}>
              <span>{r.name}<span style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--muted)' }}>{r.sub}</span></span>
              <span>{r.host}</span>
              <span style={{ fontWeight: 600, color: 'var(--muted)' }}>{r.id}</span>
              <span style={{ justifySelf: 'start', borderRadius: '999px', padding: '4px 10px', fontSize: '11px', fontWeight: 800, background: r.bg, color: r.fg }}>{r.tag}</span>
            </div>
          ))}
        </div>
      </div>
      <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--muted)' }}>ID numbers stay masked. Revealing one writes an entry to the audit log.</div>
    </>
  );
}

function ReportsView() {
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ fontSize: '26px', fontWeight: 800 }}>Reports</div>
        <div style={{ display: 'flex', gap: '4px', background: 'var(--tint2)', borderRadius: '14px', padding: '4px' }}>
          <span style={{ background: 'var(--surface)', borderRadius: '10px', padding: '8px 16px', fontSize: '13px', fontWeight: 800 }}>Daily</span>
          <span style={{ padding: '8px 16px', fontSize: '13px', fontWeight: 700, color: 'var(--muted)' }}>Weekly</span>
          <span style={{ padding: '8px 16px', fontSize: '13px', fontWeight: 700, color: 'var(--muted)' }}>Monthly</span>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(130px,100%),1fr))', gap: '12px' }}>
        {repStats.map((s) => (
          <div key={s.label} className="vp-gl" style={{ background: 'var(--bg2)', border: '1px solid var(--line)', borderRadius: '18px', padding: '14px 16px' }}>
            <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--muted)' }}>{s.label}</div>
            <div style={{ fontSize: '30px', fontWeight: 800 }}>{s.value}</div>
          </div>
        ))}
      </div>
      <div className="vp-gl" style={{ border: '1px solid var(--line)', borderRadius: '18px', padding: '16px' }}>
        <div style={{ fontSize: '15px', fontWeight: 800 }}>Visitor traffic</div>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: '12px', height: '170px', marginTop: '14px' }}>
          {trafficBars.map((b) => (
            <div key={b.label} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', justifyContent: 'flex-end', height: '100%' }}>
              <div className="vp-bar" style={{ width: '100%', borderRadius: '6px 6px 2px 2px', background: b.color, height: `${b.h}px`, animationDelay: b.delay }} />
              <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--muted)' }}>{b.label}</span>
            </div>
          ))}
        </div>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
        <span style={{ background: '#2456E8', color: '#fff', borderRadius: '12px', padding: '11px 18px', fontSize: '14px', fontWeight: 800 }}>Export PDF</span>
        <span style={{ background: 'var(--surface)', border: '1.5px solid var(--line2)', borderRadius: '12px', padding: '11px 18px', fontSize: '14px', fontWeight: 800 }}>Email this report on a schedule</span>
      </div>
    </>
  );
}

function FrontDeskView() {
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ fontSize: '26px', fontWeight: 800 }}>Front desk</div>
        <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--muted)', background: 'var(--tint2)', borderRadius: '999px', padding: '6px 12px' }}>Hide surnames: on</span>
      </div>
      <div style={{ background: 'var(--bg2)', border: '1.5px solid var(--line2)', borderRadius: '18px', padding: '16px 18px', fontSize: '16px', fontWeight: 700, color: 'var(--muted)' }}>Type a pass number or visitor code</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(280px,100%),1fr))', gap: '12px' }}>
        {deskRows.map((r) => (
          <div key={r.name} style={{ border: '1px solid var(--line)', borderRadius: '18px', padding: '16px', display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ flex: 1, minWidth: 0, fontSize: '18px', fontWeight: 800 }}>{r.name}<span style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--muted)' }}>{r.sub}</span></span>
            <span style={{ background: r.bg, color: r.fg, borderRadius: '14px', padding: '12px 18px', fontSize: '14px', fontWeight: 800 }}>{r.btn}</span>
          </div>
        ))}
      </div>
      <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--muted)' }}>Built for a lobby screen: no phone or ID numbers shown, and it clears itself after two quiet minutes.</div>
    </>
  );
}

const NAV = ['Dashboard', 'Visitors', 'Reports', 'Front desk'];
const VIEWS = [DashboardView, VisitorsView, ReportsView, FrontDeskView];

/** A working miniature of the web console with sample data. */
export function ConsolePreview({ host }: { host: string }) {
  const [view, setView] = useState(0);
  const View = VIEWS[view]!;

  return (
    <div className="vp-lite vp-console" style={{ marginTop: '48px', background: 'var(--surface)', border: '1px solid var(--line2)', borderRadius: '24px', boxShadow: '0 40px 80px -40px rgba(15,27,61,.4)', overflow: 'hidden' }}>
      <div style={{ height: '40px', background: 'var(--tint2)', borderBottom: '1px solid var(--line)', display: 'flex', alignItems: 'center', gap: '7px', padding: '0 16px' }}>
        <span style={{ width: '11px', height: '11px', borderRadius: '50%', background: 'var(--line2)' }} />
        <span style={{ width: '11px', height: '11px', borderRadius: '50%', background: 'var(--line2)' }} />
        <span style={{ width: '11px', height: '11px', borderRadius: '50%', background: 'var(--line2)' }} />
        <span style={{ marginLeft: '14px', background: 'var(--surface)', borderRadius: '999px', padding: '4px 18px', fontSize: '12px', fontWeight: 600, color: 'var(--muted)' }}>{host}</span>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'stretch' }}>
        <div style={{ flex: '0 0 220px', boxSizing: 'border-box', background: 'var(--bg2)', borderRight: '1px solid var(--line)', padding: '20px 14px', display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0, flexGrow: 0, flexBasis: '220px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '4px 8px 14px', fontWeight: 800, fontSize: '15px' }}><span style={{ width: '30px', height: '30px', borderRadius: '10px', background: '#2456E8', color: '#fff', fontSize: '11px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>CT</span>Crescent Tech Park</div>
          {NAV.map((label, i) => (
            <button key={label} onClick={() => setView(i)} aria-pressed={i === view} style={navStyle(i === view)}>{label}</button>
          ))}
        </div>
        <div style={{ flex: '1 1 480px', minWidth: 0, padding: '28px', background: 'var(--surface)', display: 'flex', flexDirection: 'column', gap: '18px', minHeight: '520px' }}>
          <View />
        </div>
      </div>
    </div>
  );
}
