import { ImageResponse } from 'next/og';

import { guides } from '~/content/pages';
import { ogPath } from '~/lib/seo';

export const dynamic = 'force-static';
export const dynamicParams = false;

const heading: Record<string, string> = Object.fromEntries([
  [ogPath('/'), 'Visitor management and digital gate passes'],
  ...guides.map((g) => [ogPath(g.path), g.h1]),
]);

export const generateStaticParams = () => Object.keys(heading).map((path) => ({ file: path.split('/').pop()! }));

/** The picture shown when a page is shared, one per page, drawn while building. */
export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '72px 80px', color: '#fff', backgroundColor: '#0F1B3D', backgroundImage: 'linear-gradient(135deg, #2456E8 0%, #1B3FB8 45%, #0B1A52 100%)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 22, fontSize: 40 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 76, height: 76, borderRadius: 38, background: '#fff' }}>
            <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#2456E8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" />
              <path d="M9 12l2.2 2.2L15.5 10" />
            </svg>
          </div>
          VisitorPro
        </div>
        <div style={{ display: 'flex', fontSize: 74, lineHeight: 1.1, letterSpacing: -2.5, maxWidth: 1000 }}>{heading[`/og/${file}`]}</div>
        <div style={{ display: 'flex', fontSize: 28, color: '#C9D8FF' }}>Mobile app for the gate. Web console for the office. By Halyx Technologies.</div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
