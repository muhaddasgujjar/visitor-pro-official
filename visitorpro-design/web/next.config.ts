import path from 'node:path';

import type { NextConfig } from 'next';

/**
 * The dashboard shares the API client, types, permission map and English strings with the mobile app
 * (`@/*` → `../mobile/src/*`, see tsconfig.json), so Turbopack's root is the folder that holds both.
 *
 * Every page is rendered on request: the Content-Security-Policy carries a fresh nonce per response
 * (src/proxy.ts), which static prerendering cannot do. That is why cacheComponents is off.
 */
const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  turbopack: {
    root: path.join(__dirname, '..'),
    rules: {
      '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' },
    },
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          // The camera is for ID and visitor photos on the walk-in form; the browser still asks first.
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(), payment=()' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
        ],
      },
    ];
  },
};

export default nextConfig;
