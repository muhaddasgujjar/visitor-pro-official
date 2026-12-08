import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { connection } from 'next/server';
import type { ReactNode } from 'react';

import { Providers } from '~/components/providers';

import './globals.css';

const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'], weight: ['500', '600', '700', '800'], variable: '--font-jakarta' });

export const metadata: Metadata = {
  title: { default: 'VisitorPro', template: '%s · VisitorPro' },
  description: 'VisitorPro reception console',
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Rendered per request, so each response's scripts carry that response's CSP nonce (src/proxy.ts).
  await connection();
  return (
    <html lang="en" dir="ltr" className={jakarta.variable}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
