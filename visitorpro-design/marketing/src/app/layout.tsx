import './globals.css';

import type { Metadata, Viewport } from 'next';
import { DM_Mono, Inter_Tight, Plus_Jakarta_Sans } from 'next/font/google';
import type { ReactNode } from 'react';

import { site } from '~/lib/site';

// The design tops out at 700: heavier text falls back to it, so do not switch to the variable font.
const inter = Inter_Tight({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-inter' });
const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-jakarta', preload: false });
const mono = DM_Mono({ subsets: ['latin'], weight: '500', variable: '--font-mono', preload: false });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: site.title,
  description: site.description,
  applicationName: site.name,
  verification: {
    ...(site.googleVerification ? { google: site.googleVerification } : {}),
    ...(site.bingVerification ? { other: { 'msvalidate.01': site.bingVerification } } : {}),
  },
};

export const viewport: Viewport = { themeColor: '#0F1B3D' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jakarta.variable} ${mono.variable}`} data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}
