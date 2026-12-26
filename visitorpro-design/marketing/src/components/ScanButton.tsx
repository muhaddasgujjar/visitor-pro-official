'use client';

import { useState } from 'react';

/** Opens the QR code of the download link. */
export function ScanButton({ path, size }: { path: string; size: number }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="vp-qrwrap" style={{ position: 'relative', display: 'inline-flex' }}>
      <button className="vp-qrbtn" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Show a QR code to download the app">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM20 14v.01M14 20h3M20 17v4" />
        </svg>
        Scan
      </button>
      {open && (
        <div className="vp-qrpop" role="dialog" aria-label="QR code to download the app">
          <svg viewBox={`-1.5 -1.5 ${size + 3} ${size + 3}`} width="158" height="158" shapeRendering="crispEdges" aria-hidden="true" style={{ display: 'block', margin: '0 auto' }}>
            <path fill="#0F1B3D" d={path} />
          </svg>
          <div style={{ marginTop: '10px', fontSize: '14px', fontWeight: 800 }}>Scan to get the app</div>
        </div>
      )}
    </span>
  );
}
