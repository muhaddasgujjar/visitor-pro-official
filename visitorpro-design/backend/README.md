# VisitorPro backend

NestJS 11 API for the VisitorPro mobile app. The rules it keeps are in
[`../docs/backend-contract.md`](../docs/backend-contract.md); every route is in
[`../docs/openapi.yaml`](../docs/openapi.yaml), served at `/v1/openapi.json`.

Built so far:

- **B1:** health, OpenAPI, auth, `/me`, organizations, members, join requests and settings.
- **B2:** visits (list, counts, home summary, duplicate and watchlist pre-check, walk-in registration
  with a signed QR pass, detail and timeline, audited ID reveal, check-in, check-out), hosts, uploads
  and files by signed URLs. ID numbers are encrypted per organization; images live in a private
  S3 bucket (SeaweedFS locally).
- **B3:** pre-booking (`/invites`), pass list, counts and detail, the gate list for offline scanning
  (token hashes only), the organization's Ed25519 public keys by `kid`, scan, manual lookup by pass
  number or one-time code, revoke and resend. Invite messages go out through the worker
  (B7). The seeded invite of Sana
  Malik (VP-0472) has the mock's one-time code `482102`.
- **B4:** visitor requests (approve books the visit and sends the pass; decline needs a reason),
  alerts by role with read state, push devices, watchlist (ID numbers encrypted, matched by keyed
  hash, shown masked), emergency roll call (start, mark safe with offline marks, alert security, end
  with a summary). Pushes go out through the worker (B7). The seed adds the
  mock's three pending requests and two alerts.
- **B5:** vehicle and equipment passes (numbered, signed QR, driver CNIC encrypted with an audited
  reveal, entry and return photos per policy, partial returns, mismatch closes as Issue and alerts
  admins once, re-open with a reason). The seed adds the mock's three equipment passes and the eight
  organization-type playbooks from `db/playbooks.json`.
- **B6:** reports (daily, weekly, monthly totals against the period before, traffic chart; PDF export
  behind a signed URL) and the audit log (newest first, type filter, stable cursor paging, CSV
  export that is itself audited and safe to open in a spreadsheet).

- **B7:** the background worker (`npm run worker`; the `worker` service in Docker) and the live
  WebSocket at `/v1/ws`. Messages to visitors, pushes and live events go through an outbox written in
  the request's transaction; the worker delivers them with retries (WhatsApp falls back to SMS) and
  runs the sweeps: overstay alerts, equipment still out at the end of the day, ID image retention
  and report PDF clean-up. `MAIL_TRANSPORT=live` sends through Resend (email), Twilio (SMS and
  WhatsApp) and Expo (push); it is required in production. See backend-contract section 13.

- **B8:** hardening. Per-account limits on the most sensitive signed-in reads (ID reveals, one-time
  code lookups); visitor data rights for admins (`GET /visitors/{id}/export`,
  `POST /visitors/{id}/erase`); the outbox on a BullMQ queue of its own so long sweeps never delay
  messages; overstay alerts judged by the visit's newest pass, as the API shows it; no signed URL for
  a file that retention or an erasure has deleted.

Every route in the spec is implemented, and the contract test checks each one against `openapi.yaml`.

## Run everything in Docker

```sh
cd visitorpro-design/backend
docker compose up -d --build      # postgres, redis, s3 (SeaweedFS), db-init (setup + migrate + seed), api
curl http://localhost:3000/v1/health
```

`db-init` creates the roles and database, applies the migrations and loads the seed, then exits.
To start again from an empty database: `docker compose down -v && docker compose up -d --build`.

## Run the API on the host (for development)

```sh
docker compose up -d postgres redis s3
cp .env.example .env
npm ci
npm run db:reset                  # roles + database (dropped first), migrations, seed
npm run dev                       # http://localhost:3000/v1, restarts on change
```

## Checks

```sh
npm run lint
npm run typecheck
npm test                          # needs postgres, redis and s3 from docker compose; makes its own visitorpro_test database
npm run build
```

CI runs the same steps (`.github/workflows/backend-ci.yml`) and builds the Docker image.

## Running in production

The API and the worker are the same image (`Dockerfile`); the worker runs `node dist/src/worker/main.js`
(`npm run worker`). Start-up checks the environment (`src/config/env.ts`) and refuses to run
half-configured. In production (`NODE_ENV=production`):

- **Secrets:** `JWT_SECRET` (at least 32 characters) and `MASTER_KEY` (32 bytes, base64:
  `openssl rand -base64 32`) come from your secret store, never from the repo. `MASTER_KEY` wraps every
  organization's keys: lose it and stored ID numbers cannot be read; leak it and they can.
- **Database roles:** `db-setup` creates `vp_owner` (owns the tables; migrations and seed only),
  `vp_app` (the API; row-level security applies, no `BYPASSRLS`) and `vp_worker` (the worker). Give
  each its own password and point `DATABASE_URL`, `DATABASE_OWNER_URL` and `DATABASE_WORKER_URL` at
  them. Do not run the seed in production.
- **Messages:** `MAIL_TRANSPORT=live` is required (`console` and `memory` are refused), with
  `RESEND_API_KEY`, `MAIL_FROM`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_SMS_FROM` and
  `TWILIO_WHATSAPP_FROM`; `EXPO_ACCESS_TOKEN` when the Expo project enforces push security.
- **Rate limits** cannot be turned off. Behind a load balancer, set `TRUST_PROXY` to the number of
  proxy hops so per-IP limits see the real client address.
- **TLS:** terminate HTTPS in front of the API; production app builds refuse `http://`. The WebSocket
  is on the same host at `/v1/ws`.
- **Storage:** a private bucket (`S3_BUCKET`); files are only reached through 60-second signed URLs.
- **CORS:** leave `CORS_ORIGINS` unset unless a browser app must call the API.

### Rate limits

All answer `429 rate_limited` with `Retry-After`. Counters live in Redis.

| Route | Limit | Counted per |
| --- | --- | --- |
| `POST /auth/signup` | 10 an hour | IP |
| `POST /auth/login` | 20 in 15 minutes; the 5th wrong password locks the account (`423 locked_out`) | IP and username |
| `POST /auth/refresh` | 60 a minute | IP |
| `POST /auth/forgot-password` | 10 in 15 minutes (and 3 per email) | IP |
| `POST /auth/reset-password` | 10 in 15 minutes | IP |
| `POST /visits/{id}/reveal-id`, `POST /equipment/{id}/reveal-id` | 30 an hour, together | account |
| `POST /passes/lookup-code` | 60 in 10 minutes | account |

### Visitor data rights

An admin can answer a visitor's access or erasure request (PRD section 9). Both are written to the
audit log. The mobile app does not call these routes; the web dashboard (Phase 2) will.

- `GET /visitors/{visitorId}/export`: the visitor with the full ID number, their visits, the
  requests made with the same phone, and 60-second links to the ID image and photo.
- `POST /visitors/{visitorId}/erase` with `{"reason": "..."}`: removes the name, phone, company, ID
  number, ID image and photo, visit emails and scenario details, and the matching requests. The
  visits stay (so counts and reports stay right); audit and watchlist entries stay. A visitor who is
  on site must be checked out first (`409 visitor_on_site`).

## Seed accounts

Password for all of them: `visitorpro`.

| Username | Crescent Tech Park (`CTP-4821`) | Lakeview Hotel (`LVH-1180`) |
| --- | --- | --- |
| sara.qureshi | admin | staff (Back Office) |
| hamza.ali | staff (Main Gate) | |
| maryam.noor | staff (Main Gate) | |
| imran.shah | guard (Main Gate) | admin |
| kamran.butt | guard (Gate 2) | |
| zoya.rehman | staff, access off (log-in answers `member_disabled`) | |
| ali.raza | no organization (to try create or join) | |

Crescent Tech Park also has sample visits (Rina Sari on site, Bilal Ahmed overstaying, Sana Malik
expected, Usman Tariq on site, Hira Farooq left, and older history) and two watchlist entries: the name
`Kashif M.` and the ID number `35202-9988552-1`.

Emails are the username without the dot at `example.com` (for example `hamzaali@example.com`).
Mail is printed to the API log (`MAIL_TRANSPORT=console`), so password-reset links show up in
`docker compose logs api`.

To send real messages locally, put the keys in a git-ignored `.env` next to `docker-compose.yml`:
`MAIL_TRANSPORT=live`, then `RESEND_API_KEY` + `MAIL_FROM` for email and `TWILIO_ACCOUNT_SID` +
`TWILIO_AUTH_TOKEN` + `TWILIO_SMS_FROM` / `TWILIO_WHATSAPP_FROM` for SMS and WhatsApp. Outside
production a channel without its keys is still printed, so each provider can go live on its own.
Apply with `docker compose up -d api worker`.

WhatsApp and SMS invites need no provider by default: with `PHONE_MESSAGES=device` (the Compose
default) the invite and resend answers carry the message (`share`), and the app opens WhatsApp or the
SMS app on the staff member's phone with it filled in; the web console shows a link that does the
same. Set `PHONE_MESSAGES=provider` (the default outside Compose) to have the worker send them
through Twilio; production then needs the Twilio keys. Email always goes through `MAIL_TRANSPORT`.

A WhatsApp link opened from the phone can only carry text, so with `PUBLIC_API_URL` set (for example
`http://<LAN IP>:3000/v1` in development, the public API address in production) every WhatsApp and
SMS pass message ends with "Your QR pass: <link>". The link opens `GET /v1/p/{cardToken}`, a pass card
page with the QR code, and WhatsApp shows the QR as the link preview (`/qr.png`). The token is signed
by the server and names the pass without holding its QR token; the page closes once the pass is used,
revoked or expired. A walk-in's pass can be sent the same way after registration
(`POST /passes/{passId}/resend` also accepts passes of visitors on site).

## Point the mobile app at this API

The app reads `EXPO_PUBLIC_API_URL` when Metro starts. Development builds allow `http://`;
certificate pinning only turns on when `API_CERT_PINS` is set, and production builds refuse
anything but `https://`.

1. Start the API (`docker compose up -d --build`) and check `curl http://localhost:3000/v1/health`.
2. In `visitorpro-design/mobile`, set the URL for where the app runs:
   - **Android emulator:** `EXPO_PUBLIC_API_URL=http://10.0.2.2:3000/v1` (10.0.2.2 is the host
     machine as seen from the emulator).
   - **iOS simulator:** `EXPO_PUBLIC_API_URL=http://localhost:3000/v1`.
   - **Real phone on the same Wi-Fi:** `EXPO_PUBLIC_API_URL=http://<your computer's LAN IP>:3000/v1`.
     Find the IP with `ipconfig` (Windows, "IPv4 Address" of the Wi-Fi adapter) or
     `ipconfig getifaddr en0` (macOS). Allow port 3000 through the firewall; on Windows, in an
     administrator PowerShell:
     `New-NetFirewallRule -DisplayName "VisitorPro API" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private`
   Put the line in `mobile/.env.local` (not committed), or set it in the shell before starting.
   Photos and ID images go straight from the phone to the S3 store by signed URL, so the phone must
   reach it too: set `S3_PUBLIC_ENDPOINT=http://<LAN IP>:8333` for the API (in `.env`, or before
   `docker compose up`) and allow port 8333 through the firewall like port 3000.
   - **Web preview in a browser** (`npx expo start --web`, port 8082): the browser calls the API from
     another origin, so the API must allow it. `CORS_ORIGINS` (comma-separated exact origins) is
     unset by default; `docker-compose.yml` sets `http://localhost:8082` and `http://localhost:3001` (the web console, `../web`). The camera, photos and
     secure storage are not available on web (a reload signs you out).
3. Restart Metro with a clean cache so the new value is picked up: `npx expo start -c`.
4. Sign in as `sara.qureshi` / `visitorpro`.

## Sign in with Google

The app's "Continue with Google" sends Google's ID token to `POST /v1/auth/google`; the API checks its
signature against Google's keys and that its audience is one of `GOOGLE_CLIENT_IDS`. A new Google user
gets a new account (onboarding follows). An email that already has an account is refused with
`account_exists`: the owner signs in with their password and taps Profile → Connect Google
(`POST /v1/me/google`), so nobody takes over an account by its address.

1. In Google Cloud Console (APIs & Services → Credentials), configure the OAuth consent screen, then
   create three OAuth client IDs: **Web application**, **iOS** (bundle ID from `mobile/app.json`) and
   **Android** (package name, plus the SHA-1 of the signing key from `eas credentials`).
2. API: set `GOOGLE_CLIENT_IDS=<web id>,<ios id>,<android id>` in `.env`, then `docker compose up -d api`.
3. App build (EAS environment variables): `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=<web id>`,
   `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=<ios id>` and `GOOGLE_IOS_URL_SCHEME=com.googleusercontent.apps.<ios id without .apps.googleusercontent.com>`,
   then make a development build (`eas build --profile development`). Expo Go cannot run Google's
   native sign-in; there the button explains that.

## Layout

- `src/` — one folder per area: `auth`, `me`, `orgs`, `members`, `settings`, `visits`, `visitors`
  (data rights), `files`, `passes`, `requests`, `alerts`, `watchlist`, `emergency`, `equipment`,
  `reports`, `audit`, `live` (WebSocket), `delivery` (email, SMS, WhatsApp, push), `worker` (outbox
  and sweeps, `worker/main.ts`), `keys` (per-organization keys, QR signing); `context` (request
  transaction, tenant and permission checks, idempotency, rate limits, error format); `common`; `db`;
  `config`.
- `db/migrations/` — hand-written SQL: tables, row-level security, grants, `SECURITY DEFINER`
  functions. The API connects as `vp_app` (no superuser, no `BYPASSRLS`); migrations and the seed
  run as `vp_owner`.
- `scripts/` — database setup, migrate, seed.
- `test/` — one spec per area, plus tenancy (API and SQL), audit append-only, idempotency, the
  permission map, the contract test against `openapi.yaml` and unit tests.
