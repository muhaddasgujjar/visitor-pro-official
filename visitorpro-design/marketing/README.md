# Visitor Pro marketing site

The public one-page site, built with Next.js from the approved Claude Design canvas "Visitor Pro marketing site" (25 December 2026). The page is static: it is rendered once, while building, and needs no API.

```
npm ci
npm run dev        # http://localhost:3002
npm run lint && npm run typecheck && npm run build
npm run e2e        # browser tests against the build, with the installed Chrome
```

## Before going live

Copy `.env.example` to `.env.local` and set the addresses, then build. They are read while building.

- `SITE_URL`: where the site is served. Without it, the canonical link and sitemap point to localhost.
- `CONSOLE_URL`: where "Open the web console" leads.
- `ANDROID_APK_URL`: the Android test app people can install until it is on Google Play (`deploy/README.md`, "The Android test app"). `GOOGLE_PLAY_URL` replaces it.
- `APP_STORE_URL`, `GOOGLE_PLAY_URL`, `APP_DOWNLOAD_URL`: leave empty until the apps are published. The buttons say "Coming soon" until then. `APP_DOWNLOAD_URL` also turns on the QR code in the download bar.

## Where things are

- `src/content`: texts and sample data. The texts of single headings and paragraphs are in the sections.
- `src/components/sections`: the sections, in the order of `src/app/page.tsx`.
- `src/components`: the parts that need JavaScript (`'use client'`) and small shared pieces.
- `src/app/globals.css`: colors for both themes, and the animations. Most follow the scroll position in CSS alone; browsers without `animation-timeline`, and people who ask for reduced motion, get the finished state.
