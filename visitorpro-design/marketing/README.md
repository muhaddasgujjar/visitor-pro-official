# Visitor Pro marketing site

The public site, built with Next.js from the approved Claude Design canvas "Visitor Pro marketing site" (25 December 2026). It is the home page plus one page per topic and kind of organization. Every page is static: rendered once, while building, and needs no API.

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

## Search engines

- Titles, descriptions, canonical links and link previews: `src/lib/seo.ts`. The same file builds the structured data. State only what is true: no price, rating or review until there is one.
- `src/content/guides.ts`, `src/content/industries.ts`: the longer pages; `src/content/faq.ts`: the questions on the home page. Check every statement against the product. Change `UPDATED` when the texts change; the sitemap states it.
- `/robots.txt` allows search engines and AI search (`OAI-SearchBot`). It refuses `GPTBot`, which collects text to train models. To allow it, delete that rule in `src/app/robots.ts`.
- `/llms.txt` lists the pages for language models. No search engine requires it.
- `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION`: tokens of the HTML tag method, if the site is not already verified through DNS.
- `INDEXNOW_KEY`: turns on `/indexnow.txt`. After a deploy, `node scripts/indexnow.mjs <site address>` tells Bing and others which pages changed. Google does not take part.
- `src/app/favicon.ico`, `src/app/apple-icon.png` and `public/logo.png` are `src/app/icon.svg` drawn at fixed sizes.

## Where things are

- `src/content`: texts and sample data. The texts of single headings and paragraphs are in the sections.
- `src/components/sections`: the sections, in the order of `src/app/page.tsx`.
- `src/components`: the parts that need JavaScript (`'use client'`) and small shared pieces.
- `src/app/globals.css`: colors for both themes, and the animations. Most follow the scroll position in CSS alone; browsers without `animation-timeline`, and people who ask for reduced motion, get the finished state.
