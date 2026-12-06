# VisitorPro mobile

Expo (SDK 58) + Expo Router, TypeScript strict. Milestones 1 to 8: foundation, accounts and organizations, visitors with the offline queue, pre-booking, gate passes and scanning, requests, alerts with push, watchlist and emergency roll call, vehicle and equipment passes with the per-type tools screen and scenarios, the admin screens (team, reports, audit log, workspace settings, organization, revoking and resending passes), and hardening (forgot password, sync conflicts, accessibility, performance, crash reporting, security review, EAS builds).

## Run

```bash
npm install
npx expo start          # scan the QR code with Expo Go (Android) or the Camera app (iOS)
```

The app runs against the in-app mock server (MSW handlers in `src/mocks/`) unless
`EXPO_PUBLIC_API_URL` is set. The mock resets each time the app starts. Every mock account uses the
password `visitorpro`:

| Username | What to try |
| --- | --- |
| `sara.qureshi` | Admin in Crescent Tech Park, staff in Lakeview Hotel: use the organization switcher |
| `hamza.ali` | Staff in Crescent Tech Park |
| `imran.shah` | Guard in Crescent Tech Park (gate layout), admin in Lakeview Hotel |
| `ali.raza` | No organization yet: onboarding, or join with `CTP-4821` or `LVH-1180` |
| `zoya.rehman` | Access turned off: log-in is refused |

Five wrong passwords lock an account for 15 minutes. "Forgot password?" on the log-in screen sends a
reset link to the account email (mock emails are `<username without the dot>@example.com`, e.g.
`hamzaali@example.com`); on the mock, "Open the emailed link (mock)" plays opening it. Admins approve join requests on the Organization
screen (Home → Manage → Organization). So you can try joining with one phone, the join screen also has
mock-only "Approve as admin" and "Decline as admin" buttons.

Admin screens (sign in as `sara.qureshi`): the Team and Reports tabs, and Home → Manage for the audit log,
workspace settings and the organization. Revoke or resend a pass from its detail screen (Passes tab):
staff can revoke only passes they issued.

The component gallery is at Profile → Component gallery.

Expo Go runs everything except what needs native code built into the app: the encrypted local
databases (SQLCipher), certificate pinning and native crash reporting. Use a development build for those
(`npx eas-cli@latest build --profile development`).

## Builds (EAS)

`eas.json` has three profiles: `development` (dev client, internal), `preview` (APK for testers) and
`production` (store builds, version numbers kept by EAS). Run `npx eas-cli@latest init` once to link
the project, then set these EAS environment variables (never commit them):

| Variable | Needed for | What |
| --- | --- | --- |
| `EXPO_PUBLIC_API_URL` | production | The API, `https://` (without it the app runs on the mock server) |
| `API_CERT_PINS` | production | Two or more base64 SHA-256 SPKI pins of the API's issuing CA and a backup |
| `API_CERT_PINS_EXPIRE` | optional | `YYYY-MM-DD` after which Android stops enforcing the pins |
| `EXPO_PUBLIC_SENTRY_DSN` | optional | Crash reporting; off when unset |
| `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` | optional | Source-map upload during the build |

A production build stops with an error when the API URL is not `https://` or there are fewer than two
pins (`app.config.ts`). The bundle id and Android package are `com.visitorpro.app`; change them in
`app.json` before the first store build if the stores need another.

## Checks (Node 24.9 or newer)

```bash
npm run lint
npm run typecheck
npm test
```

## Layout

| Path | What |
| --- | --- |
| `app/` | Routes (Expo Router): `(auth)` when signed out; onboarding, join and org-new when signed in; `(app)` tabs once an organization is active |
| `src/theme/` | Design tokens (copy of `/tokens/tokens.json`, kept in sync by a test) and type scale |
| `src/components/ui/` | Button, Card, Input, Chip, Toggle, Avatar, Sheet, Toast, BottomTabs, Text, Icon, Screen, Banner, Checkbox, loading/empty/error/offline states |
| `src/api/` | Contract types (`schema.ts`), typed client, error mapping |
| `src/mocks/` | Mock server: seed data and MSW handlers for PRD section 11, plus mock-only helpers in `devtools.ts` |
| `src/lib/permissions.ts` | Role permission map (PRD section 2) |
| `src/lib/secureStorage.ts` | Tokens, in expo-secure-store only |
| `src/lib/storage.ts` | Non-secret preferences in AsyncStorage: last organization, onboarding draft, offline profile cache |
| `src/lib/dbKey.ts`, `src/lib/encryptedDb.ts` | Key and opening of the SQLCipher-encrypted local databases (queue, gate list) |
| `src/lib/crashReporting.ts` | Sentry set-up with personal data scrubbed before anything is sent |
| `src/offline/` | Offline queue (SQLite), sync with conflict handling, gate list, Waiting to sync banner |
| `plugins/withCertificatePinning.js` | Config plugin: certificate pinning on Android and iOS |
| `app.config.ts`, `eas.json` | Build environments and the production checks |
| `src/features/auth/` | Welcome, log-in, sign-up, forgot and reset password, and `session.ts`: restore on start, refresh-token rotation, sign-out, organization switch |
| `src/features/onboarding/` | Multi-step onboarding with a resumable draft |
| `src/features/orgs/` | Join with code, organization switcher, Organization screen (type, photo policy, join code, join requests, sites) |
| `src/features/profile/` | Profile and change password |
| `src/features/playbooks/` | Playbooks for the eight organization types, generated from the canvas TYPES |
| `src/features/tools/` | Tools screen per organization type: scenarios, scenario sheet with fields and checklist, site rules with the live "Right now" row |
| `src/features/equipment/` | Equipment passes: list (Out on site, Verified, Issues), new pass, pass with QR, return check with counts, vehicle checks and return photo |
| `src/features/team/` | Team tab: counts per role, add by username, role, site, access and remove, with the last-admin rule |
| `src/features/reports/` | Reports tab: daily, weekly and monthly totals with the change, traffic chart, PDF export |
| `src/features/audit/` | Audit log with filters, paging and CSV export |
| `src/features/settings/` | Workspace settings: the six policy switches and ID image retention |
| `src/features/navigation/` | Bottom tabs built from the permission map |
| `src/i18n/` | `t()` helper and English strings (a test fails on hard-coded screen text) |
| `test/` | Jest mocks and helpers that start the real app router |
| `scripts/extract-playbooks.js` | Regenerates the playbook data from `design/canvas/Main.dc.html` |
