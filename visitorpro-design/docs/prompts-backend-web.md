# Backend prompt

Build the VisitorPro API from the attached PRD: NestJS (TypeScript), PostgreSQL with row-level security, Drizzle ORM and SQL migrations, Redis with BullMQ, an S3-compatible bucket, and an OpenAPI file served at /v1/openapi.json.

Rules: every table except users has org_id; set app.org_id per request with SET LOCAL and write row-level security policies for every table; write automated tests that try to read and write another organization's rows and must fail. The audit_log table is append-only (no update or delete grant). ID numbers are encrypted at rest with a per-organization key; images are stored privately and served by signed URLs that expire in 60 seconds. Passes carry a signed short-lived token: an Ed25519 signature over a payload with org_id, pass id, valid_from, valid_to and site, expiring with the pass. Publish the public key per organization (key id in the token header, so keys can rotate) for the mobile app, which ships only the public key and verifies the signature and the time window offline; revocation still relies on the synced gate list (GET /passes/gate-list). Every write accepts an idempotency key. Use Argon2id for passwords, a 15-minute access token and a rotating refresh token, rate limits on auth, and role guards (admin, staff, guard).

Implement the endpoints in PRD section 11, the BullMQ workers (messages by push, WhatsApp, SMS and email; nightly ID image retention; overdue-pass alerts), seed data for the eight organization-type playbooks, and a WebSocket channel per organization for on-site count, requests and alerts. Add Docker Compose for local development, GitHub Actions for tests, and a README with setup steps. Build module by module and stop after each for review, starting with auth, organizations and memberships.


# Web dashboard prompt (Phase 2)

Build the VisitorPro web dashboard in Next.js and TypeScript using the same OpenAPI client as the mobile app. Screens: organization overview, visitors table with filters and export, pre-booking and bulk invites, equipment passes, team management, watchlist, reports with charts and scheduled email, audit log search, playbook editor (scenarios, fields, checklists per organization type), settings and retention, and a front-desk screen for large displays. Reuse the mobile design tokens. Admin and staff roles only; guards use the mobile app.

