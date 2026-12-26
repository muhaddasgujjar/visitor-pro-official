import type { Metadata } from 'next';
import { Inter_Tight } from 'next/font/google';
import { connection } from 'next/server';
import type { ReactNode } from 'react';

import { Providers } from '~/components/providers';

import './globals.css';

const inter = Inter_Tight({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-inter-tight' });

export const metadata: Metadata = {
  title: { default: 'VisitorPro', template: '%s · VisitorPro' },
  description: 'VisitorPro reception console',
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Rendered per request, so each response's scripts carry that response's CSP nonce (src/proxy.ts).
  await connection();
  return (
    <html lang="en" dir="ltr" className={inter.variable}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
