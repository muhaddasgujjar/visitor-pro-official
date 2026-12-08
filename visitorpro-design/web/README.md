# VisitorPro web console

The reception console for admins and staff (Phase 2), in Next.js 16 and TypeScript. Guards use the
mobile app; a guard who signs in here is told so and offered their other organizations.

It talks to the same API as the mobile app ([`../backend`](../backend)) through the same client:
`@/…` imports come from [`../mobile/src`](../mobile/src) (the API client and types, the permission
map, the English strings and, in tests, the mock API). Only modules with no React Native or Expo code
may be imported that way; ESLint enforces the list in `eslint.config.mjs`.

Built so far:

- **W1:** sign-in, forgot password, the session, organization switching, the console shell from the
  design (`../design/canvas/Dashboard.dc.html`) and the dashboard: four stat cards, the live visitor
  log (on site, expected, left) and visitors by hour (roles that see reports), live over the API's
  WebSocket with polling every 30 seconds as the fallback.

The plan for the rest (visitors table and export, pre-booking and bulk invites, equipment passes,
team, watchlist, reports and scheduled email, audit log, playbook editor, settings and retention, and
the front-desk screen) is W2–W6.

## Run it

```sh
# The API (see ../backend/README.md): Postgres, Redis, the file store, the API and the worker.
cd ../backend && docker compose up -d --build

cd ../web
cp .env.example .env.local        # NEXT_PUBLIC_API_URL=http://localhost:3000/v1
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

## Security headers

Every page is rendered on request with a fresh nonce in its `Content-Security-Policy`
(`src/proxy.ts`, `src/lib/csp.ts`): scripts run only with that nonce, and the page may connect only
to itself and the API (HTTP and WebSocket). Framing is refused, and `Referrer-Policy`,
`X-Content-Type-Options` and `Permissions-Policy` are set in `next.config.ts`.

## Design tokens

The theme comes from `../tokens/tokens.json`, the file the mobile app uses. After changing it, run
`npm run tokens` to regenerate `src/theme/tokens.css`; a test fails while the two disagree.

## Layout

- `src/app/` — routes: `sign-in`, `forgot-password`, `(console)` (signed-in pages), `api/session`.
- `src/components/` — providers (session, queries, live updates), the shell, the console gate and UI
  pieces.
- `src/features/<name>/` — one folder per screen: data hooks, parts and tests.
- `src/lib/` — session, live connection, CSP, config, formatting.
- `src/i18n/` — every visible string, through `t()`.
- `src/test/` — test harness: the real session routes against the mobile mock API.
