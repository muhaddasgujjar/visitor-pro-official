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

Every route in the spec is implemented as of B6; B7 adds the worker and the WebSocket. B8 remains.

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
     unset by default; `docker-compose.yml` sets `http://localhost:8082`. The camera, photos and
     secure storage are not available on web (a reload signs you out).
3. Restart Metro with a clean cache so the new value is picked up: `npx expo start -c`.
4. Sign in as `sara.qureshi` / `visitorpro`. Screens whose routes come in later milestones (passes,
   requests, …) answer 404 until then.

## Layout

- `src/` — the API: `auth`, `me`, `orgs`, `members`, `settings`, `health`; `context` (request
  transaction, tenant and permission checks, idempotency, error format); `common`; `db`; `config`.
- `db/migrations/` — hand-written SQL: tables, row-level security, grants, `SECURITY DEFINER`
  functions. The API connects as `vp_app` (no superuser, no `BYPASSRLS`); migrations and the seed
  run as `vp_owner`.
- `scripts/` — database setup, migrate, seed.
- `test/` — tenancy (API and SQL), audit append-only, auth, idempotency, organizations and members,
  permission map, contract test against `openapi.yaml`, unit tests.
