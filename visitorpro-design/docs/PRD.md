# VisitorPro Mobile App PRD

Dec 5, 2026 · @Halyx Tech

## 1. Overview

VisitorPro replaces the paper register at any gate with a phone-first system: guards and reception staff capture a visitor's identity, issue a QR gate pass, track who is on site, and verify vehicles and equipment on the way in and out. This PRD covers the **mobile app (Phase 1)**; the web admin dashboard follows in Phase 2.

**Problem.** Organizations in Pakistan and similar markets log visitors on paper or in spreadsheets. Records are slow to write, impossible to search, easy to falsify, and say nothing about who is still inside during an emergency. Vehicles and equipment (event vendors, deliveries, contractors) leave with no check that what went in came back out.

**Vision.** One app that any organization can set up in five minutes and that adapts to its type (office, hotel, hospital, school, factory, warehouse, residential, events).

**Goals**

- Check a visitor in in under 30 seconds with ID capture and a gate pass.
- Show a live count of people on site and an emergency roll call.
- Issue and verify vehicle and equipment passes, with optional or required photos set per organization.
- Keep each organization's data fully separate, with an audit trail of every view, change and entry.

**Non-goals for Phase 1**

- Web dashboard, advanced analytics and billing (Phase 2).
- Hardware integrations such as barriers, turnstiles and badge printers (Phase 3).
- Facial recognition and automated ID authenticity checks.

**Success metrics**

| Metric | Target at 90 days after launch |
| --- | --- |
| Median check-in time | 30 seconds or less |
| Organizations active weekly | 50 pilot organizations |
| Visitors checked out by the end of the day | 95% or more |
| Equipment passes closed with a verified return | 90% or more |
| Crash-free sessions | 99.5% or more |

## 2. Users and roles

Four kinds of people use VisitorPro. Three have accounts; the visitor never installs anything.

| Role | Who | Main jobs |
| --- | --- | --- |
| Admin | Owner or facility manager | Creates the organization, manages members, sets policies (ID, photos, retention), reviews reports and the audit log, runs emergency roll call |
| Staff | Reception, host, HR desk | Registers and pre-books visitors, approves requests, issues passes, creates equipment passes |
| Guard | Gate personnel | Scans passes, checks visitors in and out, creates and verifies vehicle and equipment passes, raises alerts |
| Visitor | Guest, driver, vendor | Receives a QR pass and one-time code by WhatsApp, SMS or email; no account |

**Permissions**

| Action | Admin | Staff | Guard |
| --- | --- | --- | --- |
| Create or edit organization and policies | Yes | No | No |
| Add, disable or remove members by username | Yes | No | No |
| Register or pre-book a visitor | Yes | Yes | Yes |
| Approve or decline visitor requests | Yes | Yes | No |
| Scan and check in or out | Yes | Yes | Yes |
| View a stored ID image | Yes | Limited (own visitors: those they host or registered) | Yes, at the gate; every view is logged |
| Create equipment passes | Yes | Yes | Yes |
| Verify equipment returns | Yes | No | Yes |
| Edit watchlist | Yes | No | No |
| Let a watchlist match in with a note (`watchlist.override`, logged) | Yes | No | Yes |
| Revoke a gate pass with a reason (`pass.revoke`, logged) | Yes | Limited (passes they issued) | Yes |
| View reports and export | Yes | No | No |
| Read the audit log | Yes | No | No |
| Start emergency roll call | Yes | No | Yes |
| Mark people safe during a roll call (`emergency.mark`) | Yes | Yes | Yes |
| End an emergency (`emergency.end`) | Yes | No | No |

**Organizations and membership.** A person can belong to several organizations with a different role in each. Every record carries an organization ID, and a user sees only organizations they belong to. Members are added by username (an admin invites, or the person joins with an organization code and an admin approves).

## 3. Scope

The Phase 1 mobile app covers everything done at the gate and on the floor. Configuration-heavy and reporting-heavy work moves to the web dashboard.

| Area | Phase 1: mobile app | Phase 2: web dashboard |
| --- | --- | --- |
| Onboarding and sign-up | Account, organization, type, policies, first site | Bulk setup, branding |
| Visitor check-in and out | Full | Kiosk and front-desk screen |
| Pre-booking and invites | Single invite | Bulk and recurring invites, calendar sync |
| Gate passes and QR scan | Full | Pass templates |
| Vehicle and equipment passes | Full, with return verification and photos | Fleet and vendor directory |
| Requests and approvals | Full | Rules and auto-approval |
| Watchlist | View, add, remove | Import and shared lists |
| Team management | Add, disable, change role | SSO, bulk import |
| Reports | Daily, weekly, monthly summary, PDF export | Custom reports, scheduled email, CSV |
| Audit log | View and filter | Long-term search and export |
| Emergency roll call | Full | Muster-point map |
| Notifications | Push, WhatsApp, SMS | Email digests, webhooks |
| Settings and retention | Core policies | Advanced policy editor, editable scenario checklists |

**Platforms.** iOS and Android from one codebase. Phone is primary; tablets are supported at the gate with a larger layout.

**Languages.** English first, Urdu with right-to-left layout in Phase 1.5.

## 4. Core use cases

Each use case lists the actor, the happy path and the edge cases the app must handle. IDs are used in tickets and tests.

| ID | Use case | Actor | Main flow | Edge cases |
| --- | --- | --- | --- | --- |
| UC-01 | Sign up and create an organization | Admin | Enter account details, choose organization type, size and sites, set ID, photo and retention policies, finish. Home opens with an empty state | Duplicate username or email; abandoned onboarding resumes where it stopped; organization name already used |
| UC-02 | Log in and switch organization | Any | Enter username and password, land on the home screen of the last organization; the switcher lists organizations the user belongs to | Wrong password lockout after 5 tries; member disabled by admin sees a clear message; session expired |
| UC-03 | Join an organization | Staff, Guard | Enter the organization code, request access; admin approves and sets the role | Invalid or expired code; request pending; request declined |
| UC-04 | Manage members | Admin | Add by username, set role and site, disable with a toggle, remove | Cannot remove the last admin; disabling logs the person out of all devices |
| UC-05 | Walk-in check-in | Guard, Staff | Tap Register, enter name and phone, pick host and purpose, scan or type the ID, take a photo if required, accept the consent screen, issue the pass | Visitor refuses ID: staff may continue only if the policy allows; watchlist match blocks entry and alerts a guard; host not reachable; camera permission denied; duplicate visitor found by phone or ID |
| UC-06 | Pre-book a visitor | Staff, Host | Enter name and phone, pick day and time, send the invite; the guest gets a QR pass and a one-time code | Phone number invalid; invite channel fails and falls back to SMS; visitor arrives early or late |
| UC-07 | Check in with a QR pass | Guard | Scan the QR, review the visitor and host, confirm; entry time and gate are recorded | Pass expired or already used; wrong site; QR unreadable so type the code; offline scan queued for sync |
| UC-08 | Approve or decline a visitor request | Host, Staff | Open the request, approve or decline with a reason; the guard and visitor are notified | Host does not respond so escalate after a set time; the request is approved from the notification |
| UC-09 | Check out | Guard, Staff | Open the visitor or scan the pass, tap Check out; the pass is closed | Visitor left without checking out so auto close at end of day and flag; pass still has an open equipment pass so block until resolved |
| UC-10 | Overstay alert | System | When a pass expires and the visitor is still inside, alert the host and guard, then show it on Alerts and Home | Alert snoozed; visit extended by the host |
| UC-11 | Watchlist screening | Admin, Guard | Admin adds a person by name or ID number with a reason; any check-in is compared and flagged | False positive: guard overrides with a note, logged; removed entries stay in the audit log |
| UC-12 | Emergency roll call | Admin, Guard | Start emergency mode; the list of people on site appears with Safe or Not yet; mark people safe; alert security; export the list | Offline: the last synced list is shown with its time; the list is also available as an export |
| UC-13 | View reports | Admin | Open Reports, choose Daily, Weekly or Monthly, read totals and the traffic chart, export PDF | No data yet shows an empty state; large ranges load in pages |
| UC-14 | Review the audit log | Admin | Filter by ID access, passes or admin changes; export CSV | Entries cannot be edited or deleted; each entry shows actor, action, target and time |
| UC-15 | Change policies | Admin | Toggle ID scan, photo, host approval, consent, overstay alerts, watchlist; choose ID image retention of 30, 90, 180 or 365 days | Shortening retention deletes older images on the next job run and asks the admin to confirm |
| UC-16 | Delete visitor data on request | Admin | Search the visitor, delete personal data and images; the visit counts remain without personal details | Visitor is on site now so block deletion; legal hold flag keeps the record |

## 5. Vehicle and equipment passes

Every organization hosts events, deliveries and contractors, so the equipment pass is available to all organization types. A vehicle arrives carrying items; the pass records the driver, the vehicle and the item list, then checks the items again when the vehicle leaves.

**Flow**

1. **Create.** Staff or guard enters driver name, CNIC (format 12345-1234567-1), phone, plate number, vehicle type, number of people, helper and purpose.
2. **Direction.** Choose Bringing in or Taking out.
3. **Items.** Add each item with a quantity (for example speakers 4, cables 20).
4. **Entry photos.** Photograph the vehicle and the load if the organization's photo policy asks for it.
5. **Issue.** The app creates a pass with a QR code and the item list; status is Out on site.
6. **Return check.** At exit the guard counts each item, completes three vehicle checks, takes a return photo if enabled, and adds a note.
7. **Close.** All counts match: status Verified. A mismatch: status Issue, a note is required and the admin is alerted.

**Photo policy (set per organization)**

| Setting | Entry photos | Return photo |
| --- | --- | --- |
| Off | Hidden | Hidden |
| Optional | Shown, can skip | Shown, can skip |
| Required | Vehicle and load must be taken before issuing | Must be taken before closing |

**Use cases**

| ID | Use case | Actor | Notes |
| --- | --- | --- | --- |
| UC-20 | Event vendor brings equipment in | Staff, Guard | Stage, sound, decor or catering vehicles; items listed on entry and counted on exit |
| UC-21 | Delivery vehicle unloads goods | Guard | Supplier or courier; items are logged as delivered and nothing is expected back |
| UC-22 | Company equipment taken out | Staff | Laptop, projector or tool leaves the site and must come back; the pass stays open until it returns |
| UC-23 | Return verification | Guard | Count items, vehicle checks, return photo, note |
| UC-24 | Mismatch or missing item | Guard, Admin | Status Issue, note required, admin alerted, entry stays in the audit log |
| UC-25 | Lookup an open equipment pass | Any | The Out on site, Verified and Issues tabs list passes; search by plate, driver or pass number |
| UC-26 | Set the photo policy | Admin | Off, Optional or Required in Organization settings |

**Edge cases:** vehicle leaves without a return check (flagged at end of day); partial return (counts recorded, remaining items stay open); the driver changes between entry and exit (the new driver is recorded on the return); a plate is reused by a different company (a new pass, never a reused one).

## 6. Organization-type playbooks

The admin picks an organization type at sign-up. The type changes the purposes offered, the house rules shown, the extra fields in each scenario and the checklist the guard follows. It is data, not separate code: one scenario is a name, a short description, a list of form fields and a list of checks. Phase 1 ships these defaults; admins edit them in Phase 2.

| Type | Tagline | Scenarios in Phase 1 | Special rule or check |
| --- | --- | --- | --- |
| Office | Meetings, interviews, couriers, contractors, NDAs | Interview candidate, client meeting, courier drop-off, IT or vendor contractor, board or VIP guest, event company vehicle | Visiting hours 9 AM to 6 PM; host approval; NDA at check-in |
| Hotel | Loaded vehicles at the back gate, banquet vendors, guest visitors | Supplier delivery, banquet or event vendor, laundry collection, guest visitor, maintenance contractor | Loading bay hours 6 AM to 11 AM; equipment pass on every vehicle |
| Hospital | Visiting hours, wards, bed numbers, ICU approval | Patient visit, ICU or isolation visit, outpatient appointment, medical representative, supply or ambulance vehicle, event company vehicle | Visiting hours 11 AM to 1 PM and 5 PM to 7 PM computed from the clock; ward and bed number; ICU needs approval |
| School | Safe pickup with an authorized guardian list | Student pickup, early dismissal, parent meeting, admission enquiry, vendor or delivery, event company vehicle | Visitors allowed 8 AM to 2 PM; pickup code matched to the guardian list |
| Factory | Safety induction, PPE, permits to work, material passes | Contractor with induction, raw material delivery, auditor or inspector, hot work visitor, event company vehicle | PPE required (helmet, vest, safety shoes); induction confirmed; permit number for hot work |
| Warehouse | Dock slots, truck seals, driver details, load counts | Inbound truck, outbound pickup, auditor or inspector, contractor, event company vehicle | Dock slot availability; seal number recorded in and out |
| Residential | Resident approval for guests, deliveries and domestic staff | Guest visit, delivery rider, domestic help, moving truck, event company vehicle | Resident must approve each guest; monthly passes for domestic help |
| Events | Guest lists, VIP zones, crew access, vendor load-in | Ticket holder, VIP guest, crew or artist, vendor load-in | Capacity cap shown live; zone access per pass |

**Hotel example.** A loaded supplier van arrives at the back gate. The guard opens Hotel tools, picks Supplier delivery, enters driver and vehicle details, lists the goods and issues an equipment pass. When the van leaves, the guard opens the pass, counts the items and closes it as Verified or Issue.

**Hospital example.** A relative arrives at 3 PM. The app shows visiting hours are over, offers an exception request to the ward in-charge, and records the ward and bed number only if approved.

**Extension.** New types (bank, mall, university, embassy, construction site) are added as a new playbook entry and need no change to the core flows.

## 7. Functional requirements

P0 means required for the first pilot release; P1 means required for general release.

| ID | Module | Requirement | Priority |
| --- | --- | --- | --- |
| FR-01 | Auth | Sign up and log in with username and password; stay signed in with a refresh token; lock out after 5 failed tries | P0 |
| FR-02 | Auth | Password reset by email or SMS code | P1 |
| FR-03 | Onboarding | Multi-step flow collecting profile, organization name, type, size and first site, then policies; resumable | P0 |
| FR-04 | Organizations | A user can belong to many organizations; the switcher swaps all data to the chosen one | P0 |
| FR-05 | Members | Admin adds members by username, sets role and site, disables or removes; join by organization code with approval | P0 |
| FR-06 | Visitors | Register walk-in with name, phone, company, host, purpose; search by name, company or pass number; filters All, On site, Expected, Left, Overstay, each with a count | P0 |
| FR-07 | ID capture | Scan or type CNIC, passport or licence number; mask the number everywhere except on explicit reveal; store the image encrypted | P0 |
| FR-08 | Photo | Visitor photo at check-in when the policy requires it | P0 |
| FR-09 | Consent | Privacy and NDA screen with timestamp stored per visit | P0 |
| FR-10 | Pre-booking | Send an invite by WhatsApp, SMS or email with a QR pass and one-time code for a chosen day and time | P0 |
| FR-11 | Passes | Generate a pass with number, validity window, QR and status; the QR carries a signed short-lived token | P0 |
| FR-12 | Scan | Camera scan, manual code entry, and a clear result screen (valid, expired, wrong site, blocked) | P0 |
| FR-13 | Check in and out | One tap, with time, gate and actor recorded | P0 |
| FR-14 | Requests | List of requests with Approve and Decline; push notification to the host | P0 |
| FR-15 | Alerts | Overstay, watchlist match, equipment mismatch, emergency; list with read state and push | P0 |
| FR-16 | Watchlist | Add by name or ID number with a reason; screening at every check-in | P1 |
| FR-17 | Equipment passes | Create, issue, verify return, mark Issue; items, counts, vehicle checks | P0 |
| FR-18 | Photo policy | Per-organization Off, Optional or Required for entry and return photos | P0 |
| FR-19 | Playbooks | Per-type scenarios, house rules and checklists loaded from data | P0 |
| FR-20 | Emergency | Roll call with Safe and Not yet, alert security, export list | P0 |
| FR-21 | Reports | Daily, weekly, monthly totals and a traffic chart; PDF export | P1 |
| FR-22 | Audit log | Append-only log of ID views, passes, admin changes; filter and CSV export | P0 |
| FR-23 | Settings | Toggles for ID scan, photo, host approval, consent, overstay alerts, watchlist; ID image retention 30, 90, 180 or 365 days; on-site capacity (optional) | P0 |
| FR-24 | Profile | Name, photo, role, change password, sign out | P0 |
| FR-25 | Offline | Queue check-ins, check-outs and scans without a network and sync when back online | P1 |
| FR-26 | Data rights | Delete a visitor's personal data on request | P1 |

**Non-functional requirements**

| Area | Requirement |
| --- | --- |
| Speed | Home screen interactive in 2 seconds on a mid-range Android phone; scan result in under 1 second |
| Reliability | 99.9% monthly API availability; no data loss on app kill during check-in |
| Accessibility | Touch targets of 44 points or more; text scales with system settings; contrast AA |
| Devices | Android 8 and above, iOS 15 and above; 3 GB RAM phones |
| Data use | Photos compressed on the device to under 300 KB before upload |
| Observability | Crash reporting, API tracing and per-organization usage metrics |

## 8. Data model

Every table except `users` has an `org_id` column, and every query filters on it. PostgreSQL row-level security enforces this even if application code forgets.

| Entity | Key fields | Notes |
| --- | --- | --- |
| users | id, username, email, phone, name, password hash, avatar | One account across organizations |
| organizations | id, name, code, type, size, photo policy (off, optional, required), retention days, capacity | Type selects the playbook; capacity (most visitors on site at once) is optional |
| sites | id, org\_id, name | Gates, docks, front desk |
| memberships | user\_id, org\_id, role (admin, staff, guard), site\_id, active | Unique per user and organization |
| join\_requests | id, org\_id, user\_id, status | Approved by an admin |
| visitors | id, org\_id, name, phone, company, id\_type, id\_number (encrypted), id\_image\_key, photo\_key | Deduplicated by phone or ID hash |
| visits | id, org\_id, visitor\_id, host\_id, registered\_by, site\_id, purpose, scenario, status, expected\_at, in\_at, out\_at, consent\_at, overstay\_alerted\_at | Status: expected, on site, left, overstay, declined. registered\_by is the member who registered the walk-in |
| passes | id, org\_id, visit\_id, number, qr\_token, valid\_from, valid\_to, status | Token is signed and short-lived |
| equipment\_passes | id, org\_id, visit\_id, number, driver\_name, driver\_id\_hash, phone, plate, vehicle\_type, people, helper, purpose, direction, status, entry\_photo\_keys, return\_photo\_key, note | Status: out on site, verified, issue. visit\_id (optional) links the pass to the visit it came with; that visit cannot be checked out while the pass is out on site |
| equipment\_items | id, pass\_id, name, qty\_expected, qty\_returned | Mismatch if the counts differ |
| watchlist | id, org\_id, name, id\_hash, id\_number (encrypted), reason\_code, note, created\_by, created\_at | Reason code: banned, failed\_id, safety, other (note required). Lists show only the masked number |
| requests | id, org\_id, visit\_id, host\_id, site\_id, visitor name, phone, company, purpose, expected\_at, requested\_at, status, decided\_by, decided\_at, reason | Approve (creates the visit and pass; visit\_id is set then) or decline (reason required) |
| alerts | id, org\_id, type, target\_type, target\_id, title, body, audience (permission or null), at | Overstay, watchlist, mismatch, emergency, request |
| alert\_reads | alert\_id, user\_id, read\_at | Read state per member |
| devices | token, user\_id, platform, created\_at | Push tokens; one member per token; deleted on sign-out |
| audit\_log | id, org\_id, actor\_id, action, target\_type, target\_id, at | Append-only; no update or delete rights |
| emergency\_events | id, org\_id, started\_at, started\_by, ended\_at, ended\_by | With a roll-call row per person on site |
| roll\_call\_marks | event\_id, visit\_id, safe, marked\_by, marked\_at, synced\_at | Newest mark by marked\_at wins |
| playbooks | id, type, scenarios (JSON), rules (JSON) | Seed data; org overrides in Phase 2 |

**Retention.** A nightly job deletes ID images older than the organization's retention period. Visit records stay; personal fields can be erased on a data-rights request.

## 9. Security, privacy and compliance

VisitorPro stores national ID numbers, ID images and photos. These are the highest-risk data in the product, so the rules below are requirements, not options.

| Area | Requirement |
| --- | --- |
| Tenant isolation | `org_id` on every row; PostgreSQL row-level security; automated tests that try to read another organization's data and must fail |
| ID numbers | Encrypted at rest with a per-organization key; masked in lists (CNIC ·····-·······-4821); full value shown only after an explicit reveal that writes an audit entry |
| Images | Stored in a private bucket, encrypted, served by signed URLs that expire in 60 seconds; deleted after the retention period |
| Transport | TLS 1.2 or higher; certificate pinning in the mobile app |
| Passwords | Argon2id hashing; lockout and rate limits; optional second factor for admins in Phase 2 |
| Passes | QR carries a signed token that expires with the pass (Ed25519; payload: org_id, pass id, valid_from, valid_to, site); the app ships only the public key and verifies the signature and the window offline; revocation relies on the synced gate list; one-time codes are single-use |
| Audit | Append-only log; database role for the app has no update or delete rights on it |
| Consent | Privacy and NDA acceptance stored with the time and the policy version |
| Data rights | Visitor data deletion workflow; export on request |
| Device | Screens that show ID data block screenshots on Android and hide in the app switcher; secure storage for tokens |
| Watchlist | Matches are advisory; a guard can override with a note that is logged |

**Compliance targets.** Check the current status of Pakistan's data-protection law with a lawyer before launch; until then the product follows GDPR principles from day one (purpose limitation, minimization, retention limits, access and erasure rights). This keeps the product usable for customers in the UK, Europe and the Gulf. Get legal review of the consent text and retention defaults before the first pilot.

**Abuse cases to test:** a guard who copies ID data; an admin who removes the audit trail; a stolen phone (remote sign-out and token revocation); a forged QR code; a member removed from an organization who still holds a valid token.

## 10. Tech stack and architecture

The stack is TypeScript end to end: one language for the mobile app, the API and the web dashboard, so types and validation are shared.

&#91;embedded content: system architecture · 2 clients, 1 API, 3 data stores, workers\]

Both clients call the same REST API. Every request carries the organization, and the database refuses rows from any other organization.

| Layer | Choice | Why |
| --- | --- | --- |
| Mobile app | React Native with Expo, TypeScript | One codebase for iOS and Android; camera, QR scanning, push and secure storage are ready-made modules |
| App data and state | TanStack Query, Zustand, SQLite for the offline queue | Cached lists, small global state, and queued check-ins that sync later |
| Navigation | Expo Router | File-based routes that match the screens in the design |
| Web dashboard (Phase 2) | Next.js, Tailwind | Shares types and the API client with the mobile app |
| Backend | NestJS on Node, REST with OpenAPI | Modules per domain, role guards, and a typed client generated from the OpenAPI file |
| Database | PostgreSQL with row-level security | Tenant isolation enforced in the database, relational reports, append-only audit table |
| Data access | Drizzle ORM with SQL migrations | Typed queries; `SET LOCAL app.org_id` per request feeds the security policy |
| Queue and cache | Redis with BullMQ | Retries for messages, nightly retention job, rate limits |
| Files | S3-compatible private bucket | Encrypted ID images and photos, 60-second signed URLs |
| Authentication | 15-minute JWT access token, rotating refresh token, Argon2id | Remote sign-out revokes the refresh token |
| Push | Expo notifications over FCM and APNs | Approvals, alerts and emergency |
| Messaging | WhatsApp Business Cloud API, a local SMS gateway, Resend for email | WhatsApp is the main invite channel in the target market; SMS and email are fallbacks |
| Observability | Sentry for the app and API, OpenTelemetry traces | Crash-free sessions and slow-request tracking |
| Delivery | GitHub Actions, EAS Build and Update, Docker | Pull request checks, store builds and over-the-air fixes |
| Hosting | Managed cloud in a region near users | Confirm data-residency needs with the first customers |

**Why not the alternatives.** Flutter is a good mobile framework but would split the team across Dart and TypeScript. Firebase is fast to start but makes relational reports, row-level tenant isolation and an append-only audit table harder.

## 11. API surface and offline behavior

REST over HTTPS, JSON bodies, versioned under `/v1`. Every route except sign-up and log-in needs a bearer token, and the organization comes from the `X-Org-Id` header, checked against the user's memberships.

| Area | Endpoints | Roles |
| --- | --- | --- |
| Auth | `POST /auth/signup`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/change-password`, `/auth/password/forgot`, `/auth/password/reset` | Public, then any |
| Profile | `GET /me`, `PATCH /me` (name, phone, title, avatar) | Any |
| Organizations | `POST /orgs`, `GET /orgs/mine`, `PATCH /orgs/:id`, `POST /orgs/:id/code` (new join code), `POST /orgs/join`, `GET /orgs/join` (my join requests and their status) | Admin to edit |
| Members | `GET /members`, `GET /members/lookup?username=`, `POST /members`, `PATCH /members/:id`, `DELETE /members/:id`, `GET /join-requests`, `POST /join-requests/:id/decision` | Admin |
| Visitors and visits | `GET /visits?status=&q=` (status: all, on\_site, expected, left, overstay; on\_site includes overstay), `GET /visits/counts?q=` (one count per filter for the search), `GET /visits/summary` (home cards), `GET /visits/:id`, `POST /visits/:id/check-in`, `POST /visits/:id/check-out` | Any |
| Registration | `POST /visits/check` (duplicate and watchlist pre-check), `POST /visits` | Admin, staff, guard |
| ID reveal | `POST /visits/:id/reveal-id` (returns the full number and writes an `id_access` audit entry) | Admin, guard; staff only for visitors they host or registered |
| Hosts | `GET /hosts` (active admins and staff who can host a visitor) | Any |
| Pre-booking | `POST /invites` (name, phone, optional email and company, purpose, `expectedAt`, channel, `hostId`) | Any role that may register or pre-book (admin, staff, guard; section 2). A member who is not a host must send `hostId` |
| Passes | `GET /passes?status=&q=` (status: all, active, used, expired, revoked), `GET /passes/counts?q=`, `GET /passes/:id`, `POST /passes/scan`, `POST /passes/lookup-code`, `POST /passes/:id/revoke`, `POST /passes/:id/resend` | Any; scan and lookup need `visit.checkInOut`; revoke needs `pass.revoke`; resend needs `visitor.register` |
| Gate list | `GET /passes/gate-list` (offline scanning, section 10) | Any role that scans |
| Requests | `GET /requests` (waiting requests, soonest first), `POST /requests/:id/decision` | Staff, admin |
| Equipment | `GET /equipment?tab=`, `POST /equipment`, `GET /equipment/:id`, `POST /equipment/:id/return-check` | Create: admin, staff, guard. Return check: guard, admin |
| Watchlist | `GET /watchlist`, `POST /watchlist` (`{name?, idNumber?, reason, note?}`), `DELETE /watchlist/:id` | Admin. Override at registration: admin, guard |
| Alerts | `GET /alerts?unread=`, `GET /alerts/count`, `POST /alerts/:id/read`, `POST /alerts/read-all` | Any (each member reads their own) |
| Devices (push) | `POST /devices` (`{token, platform}`), `DELETE /devices/:token` | Any signed-in member |
| Emergency | `GET /emergency` (status), `POST /emergency/start`, `GET /emergency/roll-call`, `POST /emergency/mark-safe`, `POST /emergency/alert-security`, `POST /emergency/end` | Status and roll call: any. Start: admin, guard. Mark safe and alert security: any (`emergency.mark`). End: admin |
| Reports | `GET /reports?range=daily\|weekly\|monthly`, `GET /reports/export` | Admin |
| Audit | `GET /audit?type=`, `GET /audit/export` | Admin |
| Files | `POST /uploads/sign`, `GET /files/:key` (signed) | Any, logged for ID images |
| Settings | `GET /settings`, `PATCH /settings` | Admin |

**Conventions.** Idempotency key on every write so retried requests do not create duplicates; cursor pagination on lists; errors as `{code, message}` with a stable `code` the app maps to a friendly sentence. `POST /auth/login` returns 423 `locked_out` on the fifth wrong password and while the lock lasts, and 403 `member_disabled` when the person's access is turned off everywhere. `POST /auth/refresh` returns 403 `member_disabled` for a refresh token revoked because an admin turned off access, so the app can say why the user was signed out.

**Visit responses.**

- `GET /visits/:id` returns the visit with `timeline` (expected, registered, checked in, checked out, overstay, ID viewed, watchlist override; each with time and actor name), `pass`, `photoKey`, `idImageKey` and `openEquipment` (the equipment pass still out on site, or null).
- `POST /visits` returns `{visit, pass}` so the app can show the issued pass with its QR code. It returns 400 `id_required` when the ID policy is on and the ID number or ID image key is missing, 400 `photo_required` when the photo policy is required and no photo key is sent, and 400 `consent_required` without consent. A watchlist match returns 409 `watchlist_match` and raises an alert; sending `watchlistOverrideNote` lets the visitor in for roles with `watchlist.override` (403 `forbidden` for others) and writes the note to the audit log.
- `POST /visits/check` takes name, phone, ID type and ID number and returns `{duplicates, watchlist}`: visitors with the same phone or the same ID (compared by hash) who are on site or were registered today, and the watchlist reason if there is a match. It never returns an ID number.
- `POST /visits/:id/check-out` returns 409 `equipment_open` while an equipment pass linked to the visit is out on site.
- Offline sync: check-in and check-out take `at` and `POST /visits` takes `at`, the local time of an action saved offline. The server keeps it as the event time and records when the request arrived as `syncedAt` on the timeline event (null for live actions). A queued check-in whose pass was revoked meanwhile returns 409 `pass_revoked`; a queued registration that matches the watchlist returns 409 `watchlist_match`. The app shows these as rejected items with the reason, Retry (with a new idempotency key) and Discard.

**Passes and scanning.**

- `GET /passes` items are the pass with `visitorName`, `company`, `hostName` and `visitStatus`. The status is the effective one: an active pass whose window has ended reads `expired`. `GET /passes/:id` adds `siteName`, `purpose` and `deliveredVia` (the invite channel, null for walk-ins). No pass response carries the one-time code.
- `POST /passes/scan` takes `{token, siteId}`; `POST /passes/lookup-code` takes `{code, siteId}`, where the code is the one-time code or the pass number. `siteId` is the gate the phone scans at, null for members who work at every site. Both return `{result, pass, visit, action, blockedBy}`. Rules, in order: unknown token or code: `not_found`; pass revoked or visitor on the watchlist: `blocked` with `blockedBy` `revoked` or `watchlist`; visit over: `used`; pass for another site: `wrong_site`; visitor on site or overstaying: `valid` with action `check_out`; window ended: `expired`; more than two hours before the window opens (early-arrival grace): `not_yet_valid`; otherwise `valid` with action `check_in`. Scanning only checks; the check-in or check-out is the write that follows.
- One-time codes are single use: once the check-in has used the pass, the code returns `used` and the pass number is the way to look the visitor up.
- Check-in and check-out take `gate` (a site id of the organization); the timeline event returns it as `gateName` (FR-13).
- `GET /passes/gate-list` returns `{generatedAt, passes}` for visits not yet over: id, visit id, number, `tokenHash` (SHA-256 of the QR token, never the token), site, window, status, visit status, visitor name, company, host name and a `blocked` flag for watchlist matches. No ID data. The app keeps it per member and organization, refreshes it whenever it is online at the scan screen, applies the same rules offline (pass number only; one-time codes need the server) and deletes it on sign-out.
- `POST /invites` returns 400 `validation` for a time more than 15 minutes in the past or more than 31 days ahead, for the email channel without an email address, for an invalid email, and for a missing or non-host `hostId`. The pass is valid from `expectedAt` for 10 hours.

**Requests, alerts, push, watchlist and emergency (Milestone 5).**

- `POST /requests/:id/decision` takes `{decision, reason}`; a decline needs a reason (400 `validation`), and a request already decided returns 409 `conflict`. Approving creates an expected visit and its pass, sends the pass to the visitor (WhatsApp, falling back to SMS) and pushes to the members who scan; declining sends the reason to the visitor and tells the gate. Both write an audit entry (`request.approve`, `request.decline`). The response is the request with `status`, `decidedByName`, `decidedAt`, `reason`, `visitId` and `passNumber`; the visitor's phone is never returned.
- Alerts have a `target` (`{type, id}`, type one of visit, pass, equipment, emergency, requests, watchlist) that says what a tap opens, and `readAt` is the caller's own read state (read state is per member). An alert may be limited to members whose role allows an action (request alerts to `request.decide`, equipment mismatches to `equipment.verify`); others do not see it. `GET /alerts/count` returns `{unread}` for the tab badge and the Home bell. `GET /visits/summary` `openAlerts` is the same count.
- Overstay alerts come from a server job: when a pass window ends and the visitor is still on site, the visit becomes `overstay` and one alert is raised (once per visit, recorded as `overstay_alerted_at`), when the organization's overstay alerts setting is on. A pass scan blocked by the watchlist raises one alert per visit.
- Push: after sign-in, when the member has allowed notifications (the app asks only when they tap Turn on notifications), the app registers its Expo push token with `POST /devices`; a token belongs to one member at a time, and sign-out deletes it. Every alert is pushed to the phones of the members it is for. The push data is `{url, orgId, alertId?, type?}`: a tap opens `url` (switching to `orgId` first when it is another of the member's organizations); a tap that opens the app waits for the session to be restored or for log-in, through the same pending-link path as a pass link.
- `POST /watchlist` takes a name, an ID number or both, a reason (`banned`, `failed_id`, `safety`, `other`) and a note, required for `other` (400 `note_required`). Entries return `reasonCode`, `note`, `reason` (display text), `idNumberMasked` and `createdByName`, never the ID number. Adds and removes write `watchlist.add` and `watchlist.remove` audit entries whose summaries name the person or the masked number.
- `GET /emergency` returns `{active, eventId, startedAt, startedByName, accounted, total}` to every member: the app polls it every 15 seconds (and refreshes on push) to show a red banner on every screen while an emergency is on. Starting raises an emergency alert for everyone. Roll-call entries carry `markedByName` and `markedAt`. `POST /emergency/mark-safe` takes `{visitId, safe, eventId, at}`: `at` is the phone's time for a mark made offline, the newest mark by time wins, and a mark for an emergency that has ended returns 409 `emergency_ended`. `POST /emergency/alert-security` alerts the members who start emergencies (admins and guards). `POST /emergency/end` returns a summary: the roll call with `endedAt`, `endedByName`, `durationMinutes`, `accounted`, `total` and `notAccounted`, and pushes the result to everyone.

**Team, organization, reports, audit and passes (Milestone 7).**

- `GET /members/lookup?username=` (admin) finds an account before it is added: `{username, name, member}`, where `member` says the person already belongs to the organization; 404 `not_found` when no account has that username. Adding, changing and removing members write `member.add`, `member.update` and `member.remove` audit entries. The organization keeps at least one active admin: demoting, switching off or removing the last one returns 409 `last_admin`. The app also does not let an admin change their own role or access or remove themselves; another admin does that.
- `POST /orgs/:id/code` (admin) makes a new join code and returns `{code}`; the old code stops working at once and an `org.code` audit entry is written. `PATCH /orgs/:id` with `type` switches the playbook.
- `POST /passes/:id/revoke` takes `{reason}` (400 `validation` when it is shorter than three characters). Admins and guards may revoke any pass; staff only passes they issued (403 `forbidden` otherwise), through the permission `pass.revoke` (staff: own). Only an active pass can be revoked (409 `conflict`). It writes a `pass.revoke` audit entry with the reason; `GET /passes/gate-list` leaves revoked passes out, so gates drop the pass at their next sync, and a queued check-in for it returns 409 `pass_revoked`.
- `POST /passes/:id/resend` takes `{channel}` and returns `{pass, deliveredVia}`: the invite and one-time code go again by the same channel or another (WhatsApp falls back to SMS). Only for an active pass whose visitor is still expected (409 `conflict`); email only when the visitor gave an address at pre-booking (400 `validation`). It writes a `pass.resend` audit entry. The address is stored with the visit and never returned.
- `GET /passes/:id` adds `issuedById` (who registered the walk-in or sent the invite), `resendChannels`, `revokedReason` and `revokedByName`.
- `GET /reports` returns `from`, `to` and `previous`: the same totals for the period before (daily: yesterday; weekly: the 7 days before; monthly: the 30 days before), for the change shown on each tile. Daily traffic is by two-hour slot, weekly by day, monthly in 6-day blocks.
- `PATCH /settings` writes a `settings.policy` audit entry for each switch that changes, besides `settings.retention`, `settings.photo_policy` and `settings.end_of_day`.

**Password reset, sync conflicts and consent (Milestone 8).**

- `POST /auth/password/forgot` takes `{email}` and always answers 202, whether or not an account has that email, so it cannot be used to find accounts. Three requests per email per 15 minutes, then 429 `rate_limited`. The email holds a link `visitorpro://reset-password?token=…` that lasts 30 minutes.
- `POST /auth/password/reset` takes `{token, newPassword}` and returns 204. The token works once; a used, unknown or expired token returns 400 `invalid_reset_link`. A reset clears the lockout and ends every session of the account (all refresh and access tokens).
- A check-in for a visitor already on site or gone returns 409 `already_checked_in`; a check-out for a visitor already gone returns 409 `already_checked_out`. The offline queue treats these as done (another phone got there first) and tells the user, instead of marking the item failed. A check-out queued after a check-in the server rejected waits with that reason, and goes once the check-in is retried.
- `CreateVisitInput.consentVersion`: the version of the consent text the visitor accepted. The server stores it with `consentAt` and does not return it.
- Answers without a body (202 and 204) are allowed on any write.

**New fields.** `Visit.registeredById` (who registered the walk-in), `EquipmentPass.visitId` (optional link to a visit), `Settings.capacity` (number or null), the `overstay` value of the visit status filter, `CreateVisitInput.at`, `VisitEvent.syncedAt`, `VisitEvent.gateName`, `CheckInOutInput.gate`, `ScanResult.action` and `ScanResult.blockedBy`, the scan result `not_yet_valid`, and the types `PassListItem`, `PassDetail`, `PassCounts`, `GatePass` and `GateList`. Milestone 5: `VisitorRequest.requestedAt`, `decidedByName`, `decidedAt`, `reason` and `passNumber` (`visitId` is null until approved); `Alert.target`; `AlertCount`; `RegisterDeviceInput` and `PushData`; `WatchlistEntry.reasonCode`, `note` and `createdByName`, `AddWatchlistInput.note`; `RollCall.startedByName`; `RollCallEntry.markedByName` and `markedAt`; `MarkSafeInput.eventId` and `at`; `EmergencyStatus` and `EmergencySummary`; the error code `emergency_ended`; and the permissions `emergency.mark` and `emergency.end`. Milestone 8: `ForgotPasswordInput`, `ResetPasswordInput`, `CreateVisitInput.consentVersion`, and the error codes `invalid_reset_link`, `rate_limited`, `already_checked_in` and `already_checked_out`. Milestone 7: `MemberLookup`, `JoinCodeResponse`, `RevokePassInput`, `ResendPassInput` and `ResendPassResponse`; `PassDetail.issuedById`, `resendChannels`, `revokedReason` and `revokedByName`; `Report.from`, `to` and `previous` (`ReportTotals`); and the permission `pass.revoke`.

**Real-time.** The on-site count, new requests and alerts update through a WebSocket channel per organization, with polling every 30 seconds as a fallback.

**Offline behavior**

| Action | Offline | Rule on sync |
| --- | --- | --- |
| View today's visitors and passes | Works from the last sync, shown with its time | Refreshes on reconnect |
| Scan a pass | Validated locally: the Ed25519 signature and time window of the token with the shipped public key (planned; Phase 1 matches the token hash in the cached gate list), then revocation and watchlist from the cached list | Check-in is queued; the server rejects it if the pass was revoked meanwhile and the guard sees a notice |
| Check in or out | Queued with the local time | Server keeps the local time and records the sync time |
| Register a walk-in | Saved as a draft with photos stored on the device | Uploaded in order when online |
| Emergency roll call | The last synced list, shown with its sync time; marks are queued with the local time and shown with a Waiting to sync badge; the list can still be exported | Marks sync in order; the newest mark wins; a mark for an emergency that ended is rejected. Starting, ending and alerting security need a connection |
| Admin actions (members, policies) | Not available | Needs a connection |

Queued items show a clear Waiting to sync badge, and the app never loses a queued item if it is closed.

## 12. Roadmap, risks and open questions

Plan: build the mobile app first, pilot it with real organizations, then build the web dashboard. The week counts are proposed for a small team and should be set once the team is fixed.

&#91;embedded content: roadmap · 4 phases, 3 gates\]

**Risks**

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Leak of ID numbers or images | Severe: legal and trust | Encryption, short retention, signed URLs, audit log, an external security test before the pilot |
| Guards skip steps because check-in feels slow | Low adoption | 30-second target, large buttons, offline mode, field testing at a real gate |
| Weak mobile data at gates | Lost check-ins | Offline queue and local pass validation |
| WhatsApp Business approval takes time | Invites blocked | Start the application in week 1; SMS fallback |
| Consent and retention wording not legally sound | Pilots blocked | Legal review before the pilot |
| Per-type features grow without limit | Delays | Playbooks stay as data; new types wait for pilot feedback |

**Open questions**

- Which organization type is the first pilot customer?
- Do visitors ever self check-in on their own phone or a kiosk, or only through staff and guards?
- Should a host be a separate role from staff?
- Which SMS gateway and WhatsApp provider will we use?
- Which hosting region and data-residency rules apply to the first customers?
- What does the free tier include, and what is paid (per organization, per site or per visitor)?

## 13. Claude build prompts

Use these in Claude Code, in an empty repository, with this PRD and the [design canvas](https://claude.ai/artifact/ErgdfDgbbrP6UHAHQ88785) attached or pasted. Run the master prompt first, then one milestone prompt at a time; review and test each milestone before starting the next. The mobile app can be built against a mock API while the backend is written in parallel.

**Master prompt for the mobile app**

```text
You are a senior React Native engineer. Build the VisitorPro mobile app for iOS and Android from the attached PRD and design canvas.

Product: a visitor-management app. Guards and staff register visitors, issue QR gate passes, scan passes, approve requests, and verify vehicle and equipment passes. Roles: admin, staff, guard. One user can belong to several organizations; all data is scoped to the active organization.

Stack: React Native with Expo (TypeScript, strict mode), Expo Router, TanStack Query, Zustand, expo-sqlite for the offline queue, expo-camera for QR and photos, expo-secure-store for tokens, expo-notifications, React Hook Form with Zod. Use a typed API client generated from the OpenAPI file; until the backend exists, run against a mock server (MSW) that follows the same contract.

Design: match the design canvas exactly: colors, type scale, spacing, rounded cards, bottom tab bar with a center action button, large touch targets (44 points or more). Put design tokens in one theme file. Support dynamic text sizes. Build English first and wire every string through an i18n helper so Urdu with right-to-left can be added.

Rules:
1. Never show a full ID number in lists; mask it and reveal only on an explicit tap that calls the audit endpoint.
2. Block screenshots on screens that show ID data (Android) and hide them in the app switcher.
3. Store tokens only in secure storage. Never log personal data.
4. Every write sends an idempotency key. Check-in, check-out and scan must work offline through a queue that survives app restarts and shows a Waiting to sync badge.
5. Role and organization-type behavior comes from data: a role permission map and a playbook object per organization type (scenarios, rules, checklists). Do not hard-code per-type screens.
6. Photo policy per organization is off, optional or required, for entry photos and return photos on equipment passes.
7. Every screen has loading, empty, error and offline states.
8. Write unit tests for logic (permissions, playbooks, queue, validation such as CNIC format 12345-1234567-1) and component tests for the check-in and equipment flows.

Project layout: app/ (routes), src/features/<name>/ (screens, hooks, components), src/api/, src/store/, src/theme/, src/i18n/, src/offline/, src/lib/.

Work in milestones. After each one: run lint, type-check and tests, list what is done and what is not, and stop for my review. Start with Milestone 1 only.
```

**Milestone prompts**

```text
Milestone 1 - Foundation: Create the Expo project, theme and design tokens, shared components (Button, Card, Input, Chip, Toggle, BottomTabs with center action, Sheet, Toast with success and warning icons, Avatar), the API client, the mock server, the role permission map, the playbook data for the eight organization types, and CI (lint, type-check, test). Show a component gallery screen.

Milestone 2 - Accounts and organizations: Splash, welcome, sign up, log in, the multi-step onboarding (profile, organization name and type, size, first site, policies), organization switcher, join with organization code, profile and sign out. Resume onboarding where the user stopped. Persist the session in secure storage with refresh-token rotation.

Milestone 3 - Visitors: Home with live on-site card and role-aware quick actions, visitor list with search and filters (All, On site, Expected, Left), visitor detail with timeline, walk-in registration (name, phone, company, host, purpose, ID capture, photo when required, consent), check-in and check-out.

Milestone 4 - Pre-booking and passes: Pre-register with day, time and channel (WhatsApp, SMS, email), gate passes list and detail with QR, scan screen with camera, manual code entry and clear result states (valid, expired, wrong site, blocked).

Milestone 5 - Requests, alerts, watchlist, emergency: Requests list with approve and decline, alerts list with read state and push handling, watchlist add and remove with reason and screening at check-in, emergency roll call with Safe and Not yet, alert security and export.

Milestone 6 - Vehicle and equipment passes and playbooks: Tools screen per organization type with scenarios, scenario sheet with its fields and checklist, equipment pass list (Out on site, Verified, Issues), new pass (driver, CNIC, phone, plate, vehicle type, people, helper, purpose, direction, items with quantities, entry photos per policy), pass with QR, return check (count items, three vehicle checks, return photo per policy, note required on mismatch), status Verified or Issue.

Milestone 7 - Admin: Team management by username (add, role, site, disable, remove; the last admin cannot be removed), reports (daily, weekly, monthly, PDF export), audit log with filters and CSV export, workspace settings and ID retention, organization screen with photo policy, revoke a pass (admin, the staff member who issued it, or a guard at the gate; a reason is required and an audit entry written; the gate list drops it on the next sync), and resend a pass invite (same channel or another, with an audit entry).

Milestone 8 - Hardening: Offline queue edge cases, conflict handling on sync, accessibility pass (screen reader labels, contrast, text scaling), performance on a mid-range Android phone, crash reporting, security review against the PRD section 9, and store build configuration with EAS.
```

**Prompt for the backend**

```text
Build the VisitorPro API from the attached PRD: NestJS (TypeScript), PostgreSQL with row-level security, Drizzle ORM and SQL migrations, Redis with BullMQ, an S3-compatible bucket, and an OpenAPI file served at /v1/openapi.json.

Rules: every table except users has org_id; set app.org_id per request with SET LOCAL and write row-level security policies for every table; write automated tests that try to read and write another organization's rows and must fail. The audit_log table is append-only (no update or delete grant). ID numbers are encrypted at rest with a per-organization key; images are stored privately and served by signed URLs that expire in 60 seconds. Passes carry a signed short-lived token: an Ed25519 signature over a payload with org_id, pass id, valid_from, valid_to and site, expiring with the pass. Publish the public key per organization (key id in the token header, so keys can rotate) for the mobile app, which ships only the public key and verifies the signature and the time window offline; revocation still relies on the synced gate list (GET /passes/gate-list). Every write accepts an idempotency key. Use Argon2id for passwords, a 15-minute access token and a rotating refresh token, rate limits on auth, and role guards (admin, staff, guard).

Implement the endpoints in PRD section 11, the BullMQ workers (messages by push, WhatsApp, SMS and email; nightly ID image retention; overdue-pass alerts), seed data for the eight organization-type playbooks, and a WebSocket channel per organization for on-site count, requests and alerts. Add Docker Compose for local development, GitHub Actions for tests, and a README with setup steps. Build module by module and stop after each for review, starting with auth, organizations and memberships.
```

**Prompt for the web dashboard (Phase 2)**

```text
Build the VisitorPro web dashboard in Next.js and TypeScript using the same OpenAPI client as the mobile app. Screens: organization overview, visitors table with filters and export, pre-booking and bulk invites, equipment passes, team management, watchlist, reports with charts and scheduled email, audit log search, playbook editor (scenarios, fields, checklists per organization type), settings and retention, and a front-desk screen for large displays. Reuse the mobile design tokens. Admin and staff roles only; guards use the mobile app.
```
