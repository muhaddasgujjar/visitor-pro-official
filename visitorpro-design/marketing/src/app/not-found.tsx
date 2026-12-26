import '~/app/guide.css';

import type { Metadata } from 'next';
import Link from 'next/link';

import { Footer } from '~/components/Footer';
import { Header } from '~/components/Header';
import { ThemeScript } from '~/components/ThemeScript';
import { topics } from '~/content/guides';

export const metadata: Metadata = { title: 'Page not found | VisitorPro' };

export default function NotFound() {
  return (
    <div id="vp-root" className="vp-root" style={{ background: 'var(--bg)', color: 'var(--ink)', overflowX: 'clip' }} suppressHydrationWarning>
      <ThemeScript />
      <Header base="/" />
      <div className="vp-lift">
        <main className="vp-guide">
          <h1>This page does not exist</h1>
          <p className="vp-g-answer">The address may be mistyped, or the page may have moved.</p>
          <nav className="vp-more" aria-label="Other pages">
            <Link href="/">Home</Link>
            {topics.map((g) => (
              <Link key={g.path} href={g.path}>
                {g.name}
              </Link>
            ))}
          </nav>
        </main>
      </div>
      <Footer base="/" />
    </div>
  );
}
