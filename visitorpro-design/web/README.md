# VisitorPro web console

The reception console for admins and staff (Phase 2), in Next.js 16 and TypeScript. Guards use the
mobile app; a guard who signs in here is told so and offered their other organizations.

It talks to the same API as the mobile app ([`../backend`](../backend)) through the same client:
`@/…` imports come from [`../mobile/src`](../mobile/src) (the API client and types, the permission
map, the English strings and, in tests, the mock API). Only modules with no React Native or Expo code
may be imported that way; ESLint enforces the list in `eslint.config.mjs`.

What it does:

- **Dashboard (W1):** four stat cards, the live visitor log (on site, expected, left) and visitors by
  hour, live over the API's WebSocket with polling every 30 seconds as the fallback. Sign-in, forgot
  password, the session and organization switching.
- **Visitors and pre-registrations (W2):** the visitors table with filters, search, a detail drawer,
  the audited ID reveal and CSV export; pre-booking and bulk invites from a CSV file.
- **Equipment passes, team, watchlist (W3).**
- **Reports and audit log (W4):** daily, weekly and monthly reports with charts and a PDF, report
  emails on a schedule, and audit log search and CSV export.
- **Playbook and settings (W5):** the organization's own visit purposes, house rules and scenarios
  (questions and checklists), with reset to the type's defaults; visitor policies, ID retention,
  equipment pass photos, capacity and the end of the working day.
- **Front desk (W6):** `/front-desk`, a full-screen page for a reception display or a touch screen.
  Today's arrivals and who is on site, check-in and check-out in one tap, and lookup by pass number
  or visitor code. Because the screen can face the lobby it shows first names and an initial by
  default ("Hide surnames", remembered per display), never phone or ID numbers. It clears what the
  last person typed after two quiet minutes and keeps the display awake where the browser allows.
- **Register walk-in:** `/register`, for a visitor who arrives without an invite. It follows the
  organization's settings (ID number and photo, visitor photo, consent) and the mobile app's rules:
  a warning about a possible duplicate, and a stop at a watchlist match that only a role with
  `watchlist.override` may pass, with a note for the audit log. Photos come from the computer's camera
  or a file, are redrawn as a JPEG under 300 KB (which drops the file's metadata) and go straight to
  the file store. The visitor is checked in at once; the pass shows its QR code and can be sent by
  WhatsApp or SMS. It needs a connection: only the mobile app registers visitors offline.

## Run it

```sh
# The API (see ../backend/README.md): Postgres, Redis, the file store, the API and the worker.
cd ../backend && docker compose up -d --build

cd ../web
cp .env.example .env.local        # the API and the file store, as the browser reaches them
npm ci
npm run dev                       # http://localhost:3001
```

Sign in with a seed account (password `visitorpro`): `sara.qureshi` (admin at Crescent Tech Park,
staff at Lakeview Hotel), `hamza.ali` (staff), or `imran.shah` (guard at Crescent, admin at Lakeview).

The API must allow this site's origin: `CORS_ORIGINS` in `../backend/docker-compose.yml` includes
`http://localhost:3001`. For another address, set `CORS_ORIGINS` for the API.

A production build runs the same way: `npm run build && npm start` (port 3001).

## Checks

```sh
npm run lint
npm run typecheck
npm test                          # Vitest, against the mobile app's mock API; no server needed
npm run build
```

CI runs the same steps (`.github/workflows/web-ci.yml`), installing only this folder.

## End-to-end tests

`e2e/` holds Playwright tests that drive the production build against the real stack: sign-in and
sign-out, the guard hand-off, a pre-registered visitor checked in and out at the front desk, a walk-in
registered with photos from Chrome's test camera, and an accessibility scan (axe, WCAG 2.2 AA; serious and critical problems fail) of every console page.

```sh
cd ../backend && docker compose up -d --build     # the API with the development seed
cd ../web
npm run build && npm start &      # with .env.local from "Run it": photos need NEXT_PUBLIC_FILES_ORIGIN
npm run e2e
```

They use the installed Google Chrome, so Playwright needs no browser download. Each test makes the
visitors it needs through the API, with WhatsApp invites only: with `MAIL_TRANSPORT=live` in
`../backend/.env` an email invite would really be sent. `E2E_BASE_URL`, `E2E_API_URL` and
`E2E_PASSWORD` point the tests elsewhere. CI runs them on a fresh stack
(`.github/workflows/e2e.yml`).

## How the session works

- **Sign-in** posts to `/api/session` on this app. Its server calls the API and keeps the refresh
  token in an `httpOnly`, `SameSite=Strict` cookie limited to `/api/session` (`Secure` outside
  development). The page gets only the 15-minute access token and keeps it in memory, never in
  storage.
- **Calls to the API** go straight from the browser with that token. On a 401 the client asks
  `/api/session/refresh` for a new token and retries once. A page load does the same to resume the
  session.
- **Refreshing rotates the refresh token,** and the API treats a reused one as stolen. So only one
  refresh runs at a time, in a tab and across tabs (Web Locks API).
- **Cross-site requests** to `/api/session` are refused: each must carry the `X-VisitorPro` header and,
  when the browser says, come from this site.
- **Sign-out** ends the API session and deletes the cookie.
- **Behind a proxy:** the session routes pass on `X-Forwarded-For` so the API's per-IP limits see the
  visitor. Set the API's `TRUST_PROXY` to count the hops in front of it, this app included.

## Sign in with Google

Off until `NEXT_PUBLIC_GOOGLE_CLIENT_ID` is set at build time. In Google Cloud (Google Auth Platform, Clients)
make an OAuth client of type "Web application" with the redirect addresses
`http://localhost:3001/sign-in/google` and `https://<console host>/sign-in/google`, and put its id here and in
the API's `GOOGLE_CLIENT_IDS`. There is no client secret: the console uses the redirect flow with an ID token.

`POST /api/session/google/start` keeps a state and a nonce in an httpOnly cookie and answers with Google's
address; Google returns to `/sign-in/google`, and `POST /api/session/google` compares both before the API
verifies the token. An existing account is never taken over by its email address: its owner signs in with the
password once and picks Connect Google in the account menu.

## Security headers

Every page is rendered on request with a fresh nonce in its `Content-Security-Policy`
(`src/proxy.ts`, `src/lib/csp.ts`): scripts run only with that nonce, and the page may connect only
to itself, the API (HTTP and WebSocket) and the file store. The camera is allowed for this site only,
for the walk-in form. Framing is refused, and `Referrer-Policy`,
`X-Content-Type-Options` and `Permissions-Policy` are set in `next.config.ts`.

## Design tokens

The theme comes from `../tokens/tokens.json`, the file the mobile app uses. After changing it, run
`npm run tokens` to regenerate `src/theme/tokens.css`; a test fails while the two disagree.

`src/app/globals.css` adds the console's own finish on top: the marketing site's typeface (Inter Tight), weights,
corners, shadows, and the `control` and `navy-surface` utilities. Colors that carry meaning stay the tokens'.

## Layout

- `src/app/` — routes: `sign-in`, `forgot-password`, `(console)` (signed-in pages), `api/session`.
- `src/components/` — providers (session, queries, live updates), the shell, the console gate and UI
  pieces.
- `src/features/<name>/` — one folder per screen: data hooks, parts and tests.
- `src/lib/` — session, live connection, CSP, config, formatting.
- `src/i18n/` — every visible string, through `t()`.
- `src/test/` — test harness: the real session routes against the mobile mock API.
- `e2e/` — Playwright tests against the running stack.
