# VisitorPro backend contract

The rules the API keeps, for the mobile app, the web dashboard (Phase 2) and the backend itself. The
route-by-route shapes are in [`openapi.yaml`](openapi.yaml), served by the API at `/v1/openapi.json`.
Both were written from the mobile app's typed client (`mobile/src/api/client.ts`, `schema.ts`,
`errors.ts`) and its mock server (`mobile/src/mocks/handlers.ts`, `db.ts`). Where they disagree with
the PRD, **the mock server wins** for status codes and error codes, because the app was built and
tested against it. PRD section 11 has the per-route behaviour in prose; this file does not repeat it.

## 1. Transport and versions

- REST over HTTPS, JSON bodies, base path `/v1`. Local development: `http://localhost:3000/v1`.
- `GET /v1/health` answers `{status, db, redis}` (200, or 503 when a dependency is down).
- `GET /v1/openapi.json` serves `docs/openapi.yaml` as JSON.
- Answers without a body (202, 204) are allowed on any write. The app accepts both.

## 2. Headers

| Header | When | Rule |
| --- | --- | --- |
| `Authorization: Bearer <access token>` | Every route except `/auth/signup`, `/auth/login`, `/auth/refresh`, `/auth/password/forgot`, `/auth/password/reset`, `/health`, `/openapi.json` | Missing, expired or revoked: 401 `unauthorized` |
| `X-Org-Id` | Org-scoped routes (all except auth, `/me`, `/orgs`, `/orgs/mine`, `/orgs/join`, `/devices`) | Not a member: 403 `wrong_org`. Membership turned off: 403 `member_disabled` |
| `Idempotency-Key` | Every POST, PATCH and DELETE, signed in or not | Missing: 400 `idempotency_key_required`. 8 to 128 characters |
| `Idempotent-Replay: true` | Set by the server | On an answer replayed from a stored key |
| `Retry-After` | Set by the server | On 429 `rate_limited`, in seconds |

## 3. Errors

Every error body is `{code, message}`. `code` is stable and one of `ErrorCode` in `openapi.yaml`;
`message` is English for logs and fallbacks. The app shows its own sentence for each code.

| Status | Codes |
| --- | --- |
| 400 | `validation`, `idempotency_key_required`, `wrong_password`, `invalid_reset_link`, `id_required`, `photo_required`, `equipment_photo_required`, `consent_required`, `note_required` |
| 401 | `unauthorized` (also a wrong username or password at log-in) |
| 403 | `forbidden` (role), `wrong_org`, `member_disabled` |
| 404 | `not_found`, `invalid_code` (unknown join code) |
| 409 | `conflict`, `last_admin`, `username_taken`, `email_taken`, `org_name_taken`, `watchlist_match`, `equipment_open`, `pass_revoked`, `emergency_ended`, `already_checked_in`, `already_checked_out`, `visitor_on_site` |
| 423 | `locked_out` |
| 429 | `rate_limited` |
| 500 | `unknown` (no detail leaks) |

Unknown routes answer 404 `not_found`; a body that is not JSON answers 400 `validation`.

## 4. Idempotency

- Every write needs `Idempotency-Key` (any write may answer 400 `idempotency_key_required` or 409
  `conflict` for a reused key). The server stores the answer (status and body) under
  *(scope, key)*: the scope is the signed-in user, or for signed-out routes the route itself.
- A repeat with the same key and the same request replays the stored answer with
  `Idempotent-Replay: true`, without running the write again. The same key with a different method,
  path or body answers 409 `conflict`.
- Successful answers are stored in the same database transaction as the write, so a write and its
  stored answer commit together. Errors the route itself raises (4xx after authentication,
  organization and role checks pass) are stored too, so a retry gets the same answer; errors from those
  checks (401, 403 `wrong_org`, 403 `member_disabled`, 403 `forbidden`, 429) and 5xx are not stored,
  so a retry after refreshing the token works with the same key. The app's offline queue relies on this.
- Stored bodies are encrypted (AES-256-GCM, key from the master key) and kept 24 hours.

## 5. Pagination

Lists answer `{items, nextCursor}`. Send `cursor` (opaque) and `limit` (1 to 100, default 20).
`nextCursor` is null on the last page.

## 6. Authentication

- Passwords: Argon2id. At least 8 characters.
- Access token: a JWT (HS256) that lasts 15 minutes (`expiresIn: 900`), carrying the user id and the
  sign-in (session) id. Every request also checks the session is still live, so revoking a session
  ends its access tokens at once, not after 15 minutes.
- Refresh token: random, opaque, stored only as a SHA-256 hash, lasts 30 days. Each refresh rotates it.
  **Reuse detection:** presenting a token that was already rotated revokes the whole family (that
  sign-in on every device holding it) and answers 401 `unauthorized`.
- Log-in: 401 `unauthorized` for a wrong username or password (no hint which). The fifth wrong password
  in a row locks the account for 15 minutes: 423 `locked_out`, also while the lock lasts. A right
  password resets the count. 403 `member_disabled` when the account has memberships and all are off.
- An admin turning a member's access off revokes every session of that person with the reason
  `member_disabled`: their next refresh answers 403 `member_disabled`, so the app can say why.
- Change password: 400 `wrong_password` for a wrong current password; other sessions end.
- Forgot password: 202 for every valid email, account or not. Three requests per email per 15
  minutes, then 429 `rate_limited`. The email holds `visitorpro://reset-password?token=…`; the token
  lasts 30 minutes, works once, and is stored only as a hash.
- Reset: 204; 400 `invalid_reset_link` for a used, unknown or expired token. A reset clears the
  lockout and ends every session of the account.
- Rate limits (per client IP, fixed windows, Redis): log-in 20 per 15 minutes per IP and username,
  sign-up 10 per hour, refresh 60 per minute, forgot 10 per 15 minutes, reset 10 per 15 minutes.

## 7. Tenancy

- One account can belong to several organizations, with a role (`admin`, `staff`, `guard`), an
  optional site and an `active` flag in each (`memberships`).
- Every table except `users` has `org_id` (per-account tables live in the `account` schema; see 9).
- Each request runs in one database transaction that first sets `SET LOCAL app.user_id` and, for
  org-scoped routes, `SET LOCAL app.org_id` (after checking the membership). PostgreSQL row-level
  security on every table only lets the transaction see and write that organization's rows, so a
  query that forgets a filter still cannot cross organizations.
- The API connects as `vp_app`: not a superuser, not the table owner, no `BYPASSRLS`. Tables belong
  to `vp_owner`, which only migrations and the seed use.

## 8. Permissions

One map, shared by the server, the app (`mobile/src/lib/permissions.ts`) and `openapi.yaml`
(`x-permissions`): for each action, `full`, `own` or `none` per role. A test fails if the three
differ. Routes name the action they need (`x-permission` in `openapi.yaml`); no controller checks a
role name. `own` means the route narrows to the caller's own rows (staff reveal IDs of visitors they
host or registered; staff revoke passes they issued). 403 `forbidden` when the grant is `none`.

## 9. Data rules

- **Per-account tables** (`account` schema, no `org_id`): sessions and refresh tokens, password
  resets and reset requests, push devices, idempotency keys. Signed-in routes reach them through
  row-level security keyed on `app.user_id`; signed-out routes only through narrow
  `SECURITY DEFINER` functions the app role may execute. The app role has no direct grant to read
  refresh tokens or resets.
- **Child tables** (`equipment_items`, `alert_reads`, `roll_call_marks`, …) copy `org_id` and have a
  composite foreign key `(org_id, parent_id)`, so a child cannot point at another organization's row.
- **`audit_log`** is append-only: the app role has `SELECT` and `INSERT` only.
- **`playbooks`** is a shared read-only table (`SELECT` only for the app); changes come by migration
  or seed. Organization overrides (Phase 2) will be a separate table with `org_id`.
- **ID numbers** (B2): envelope encryption, AES-256-GCM, with a data key per organization wrapped by
  the master key (an environment variable for now, a KMS later). Matching (duplicates, watchlist)
  uses a keyed HMAC-SHA-256 of the normalized number, never the number. Responses carry only the
  masked number (`·····-·······-4821`); the full number only from the audited reveal routes.
  A ciphertext names its data key (kid), so retired keys still decrypt old rows.
- **Images** (B2): a private bucket, objects under `<org_id>/<key>`; uploads and views by presigned
  URLs that expire in 60 seconds. `POST /uploads/sign` records the key for the organization and
  purpose; a visit accepts a key only if it is this organization's, of the right purpose, unused and
  actually uploaded. Viewing an ID image needs `id.view` (staff: their own visitors) and is audited.
  ID images deleted after the organization's retention period (B7 job).
- **Overstay** (B2) is derived, not stored: on site and the pass's `validTo` has passed.
- **Consent** (B2): `consentAt` and `consentVersion` are stored with the visit; the version is not returned.

## 10. Passes and QR tokens (B3)

B2 already issues the walk-in pass with a signed token (below); the pass routes come in B3.

- `qrToken` is `base64url(header).base64url(payload).base64url(signature)`, Ed25519 over the first two
  parts. Header `{alg: "EdDSA", kid}`; payload `{org, pass, site, nbf, exp}` (`valid_from`, `valid_to`
  as Unix seconds). It expires with the pass.
- Each organization has its own signing key; the private key is wrapped by the master key in the
  database and never in the repository. `GET /passes/keys` publishes the organization's public keys by
  `kid`, so keys rotate without breaking passes already sent.
- Revocation is not in the token: gates rely on the synced `GET /passes/gate-list`, which leaves
  revoked passes out and carries only SHA-256 hashes of tokens.
- An invite (`POST /invites`) creates an expected visit and a pass valid from `expectedAt` for ten
  hours, and sends a six-digit one-time code with it. Only a keyed HMAC of the code is stored (a key per
  organization); `POST /passes/lookup-code` finds a pass by its number or by that code. After check-in
  the code reads as `used`; the pass number still finds the visitor. A resend sends a new code and the
  old one stops working.
- A failed WhatsApp delivery falls back to SMS; `deliveredVia` names the channel actually used. Until
  B7, messages go to the memory or console transport (`MAIL_TRANSPORT`), which fail WhatsApp for
  numbers ending 0000, as the mock does.
- Scan and lookup results, in order: `not_found` (unknown, or another organization's), `blocked`
  (revoked, or the visitor matches the watchlist: one alert per visit), `used` (visit over),
  `wrong_site`, `valid` with `check_out` (visitor on site), `expired`, `not_yet_valid` (more than two
  hours early), `valid` with `check_in`.

## 10a. Requests, alerts, push and emergency (B4)

- **Requests** come from the visitor link (not this API yet). Roles with `request.decide` see pending
  ones, soonest first. Approving books an expected visit, issues its pass with a one-time code, sends it
  to the visitor by WhatsApp (SMS fallback) and pushes to the gate; declining needs a reason, which the
  visitor is sent. A second decision is 409 `conflict` (the row is locked, so two hosts cannot both win).
- **Alerts** have an audience: a permission action, or none for everyone. A member sees alerts whose
  audience their role is allowed, and has their own read state. Raising an alert pushes it to the phones
  of the members it is for (`data.url` as in the app's `alertLinks.ts`).
- **Push devices** (`account.devices`): a token belongs to one account; registering it again from
  another account moves it. Tokens of other members are read only through
  `account.org_push_targets(roles)`, for active members of the request's organization, by a member of
  it. Until B7, pushes go to the memory or console transport.
- **Emergency**: one at a time per organization (a second start returns the running one). The roll
  call is everyone on site now. The newest mark by the phone's `at` wins; a mark for an ended emergency
  is 409 `emergency_ended`. "Security alerted" is for roles with `emergency.start`.

## 10b. Vehicle and equipment passes (B5)

- **Numbers** are `EQ-1001`, `EQ-1002`, … per organization. The plate is stored normalized (`lea 5521`
  becomes `LEA-5521`), and search finds it typed either way, as well as by driver or number.
- **The driver's CNIC** is protected like a visitor's ID (section 9): only the masked form is returned,
  and `reveal-id` is audited. Staff may reveal only on passes they issued or for their own visitors.
- **The QR** is an Ed25519 token `{org, equipment, iat}` signed with the organization's key. The gate
  finds the pass by number; the token does not expire.
- **Photos** follow the organization's photo policy: `required` needs two entry photos and one return
  photo (400 `equipment_photo_required`); `off` drops any keys sent. Each key must be a fresh upload of
  the organization, used once.
- **Return check**: every item still out is counted, and all three vehicle checks are answered. A partial
  return keeps the pass out, and is allowed only when nothing extra came back and every check passed. Any
  difference or failed check closes the pass as `issue`, and a note is required (400 `note_required`). It
  also alerts roles with `equipment.reopen`, once per pass. The pass is locked while it is checked.
  Re-opening needs a reason; the next check counts only what is still out, and the history stays.
- **Playbooks**: the `playbooks` table holds the eight organization types from `backend/db/playbooks.json`
  (a copy of the app's `PLAYBOOKS`, kept equal by a test). It is read-only for the API, and there is no
  route yet. The end-of-day sweep of passes still out is a B7 job.

## 10c. Reports and audit log (B6)

- **Reports** count in `APP_TIMEZONE`. Daily runs from local midnight to now and compares with the
  whole of yesterday. Weekly is the last 7 days and monthly the last 30 (today included), each against
  the same length before. Visitors are visits not declined whose check-in (or expected time) falls in
  the period. Pending counts requests still pending that arrived in it. Traffic counts check-ins: two-hour
  bars from 8 AM for daily, one bar a day for weekly, five bars of six days for monthly. An unknown
  `range` reads as daily, as in the mock.
- **Report export** builds a one-page PDF with counts only, no personal data. It is stored under the
  organization in the private bucket and returned as a 60-second signed URL. Clearing out old exports
  is a B7 job.
- **Audit list**: newest first. `cursor` is opaque: it holds the time and id of the last entry, so
  entries written while someone scrolls do not shift the pages. An unknown `type` matches nothing.
- **Audit export**: CSV (`text/csv`), up to 50,000 newest entries. A cell that a spreadsheet would run as a formula
  (starting with `=`, `+`, `-`, `@`, a tab or a carriage return) gets a leading `'`. Each export
  writes an `audit.export` entry (type `admin`) after it reads, so an export never lists itself.

## 11. Audit

Sensitive actions write an `audit_log` row in the same transaction: `id.view` (type `id_access`),
`pass.*` and `equipment.*` (`passes`), `member.*`, `org.*`, `settings.*`, `watchlist.*`, `request.*`, `audit.export` (`admin`). Summaries
never hold a full ID number.

## 12. Logs

Structured JSON (pino). Never logged: request or response bodies, `Authorization`, cookies,
passwords, tokens, reset links. Messages are scrubbed of emails, phone numbers and ID numbers. Each
line carries a request id, method, route, status and duration, and the user id (opaque) when known.

## 13. Real-time and the worker (B7)

A WebSocket per organization (`/v1/ws`, the access token and `X-Org-Id` at connect) pushes
`onsite.count`, `request.new` and `alert.new`. The app falls back to polling every 30 seconds.

- **Sign-in.** The `Authorization: Bearer` and `X-Org-Id` headers on the upgrade request (the phone
  app). A client that cannot set headers (a browser) sends `{"type":"auth","token","orgId"}` as its
  first message within 10 seconds. Tokens never go in the URL. The same checks as a request: the
  token, a live session, an active membership.
- **Messages,** server to client only, JSON `{"type","data"}`:
  - `ready` `{orgId, role}` once signed in, then `onsite.count` `{count}` with the current count;
  - `onsite.count` `{count}` whenever someone is checked in or out (or registered on site);
  - `request.new` `{requestId}` to roles that decide requests;
  - `alert.new` `{alertId, type, title}` to the roles the alert is for (as in `GET /alerts`).
- **Closing.** 4400 a bad first message, 4401 sign in again (bad or expired token, ended session,
  member turned off), 4403 not a member of the organization, 4408 no sign-in within 10 seconds.
  Checks run again every minute and the socket closes when the access token expires; the app
  reconnects with a fresh token.
- **Outbox.** Messages to visitors, pushes and live events are written to an outbox in the request's
  own transaction (a failed request sends nothing) and delivered by the worker (`vp_worker`), with
  retries (30 s doubling, at most an hour, six tries). Events are written by database triggers, so
  every path that changes who is on site, adds a request or raises an alert sends one. The app role
  can add outbox rows of its organization only and never read them.
- **WhatsApp fallback.** A WhatsApp invite the provider refuses (or that fails six times) goes by SMS,
  and the pass's `deliveredVia` becomes `sms`. The invite and resend answers name the channel the
  message was queued on; with the memory and console transports numbers ending 0000 fail WhatsApp at
  once, as in the mock, so those answers already say SMS.
- **Sweeps** (per organization, under its row-level security): overstay alerts every minute (one per
  visit, when the setting is on); equipment still out after the end of the day it was issued is
  flagged with one `unreturned` alert for those who verify returns; ID images older than the
  retention are deleted nightly at 02:00 and the visitor no longer points at them; report PDFs are
  deleted after an hour.

## 14. Milestones

`x-milestone` in `openapi.yaml` marks which backend milestone implements each route. Until a route
is implemented the server answers 404 `not_found` for it; the app runs against the mock for those.

| Milestone | Routes |
| --- | --- |
| B1 | health, openapi, auth, me, orgs, members, join requests, settings |
| B2 | visits, hosts, uploads, files |
| B3 | invites, passes, gate list, keys, scan |
| B4 | requests, alerts, devices, watchlist, emergency |
| B5 | equipment (and the playbook seed) |
| B6 | reports, audit |
| B7 | workers and WebSocket (no new routes) |

## 15. Stack notes

NestJS 11 on Node 24+, TypeScript 6 (strict). NestJS 12 and TypeScript 7 were out when B1 started,
but Nest 12 ships only as ES modules and TypeScript 7 is not supported by ts-jest yet; moving up is a
later, separate change. PostgreSQL 17, Drizzle ORM with hand-written SQL migrations (the row-level
security policies are SQL anyway), Redis 7, and SeaweedFS locally for S3 (MinIO images are no longer published on Docker Hub).
