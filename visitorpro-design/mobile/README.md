# VisitorPro mobile

Expo (SDK 58) + Expo Router, TypeScript strict. Milestones 1 to 6: foundation, accounts and organizations, visitors with the offline queue, pre-booking, gate passes and scanning, requests, alerts with push, watchlist and emergency roll call, and vehicle and equipment passes with the per-type tools screen and scenarios.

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

Five wrong passwords lock an account for 15 minutes. On the join screen the mock adds "Approve as admin"
and "Decline as admin" buttons, because the admin's approval screen comes in Milestone 7. The component
gallery is at Profile → Component gallery.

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
| `src/features/auth/` | Welcome, log-in, sign-up, and `session.ts`: restore on start, refresh-token rotation, sign-out, organization switch |
| `src/features/onboarding/` | Multi-step onboarding with a resumable draft |
| `src/features/orgs/` | Join with code, organization switcher |
| `src/features/profile/` | Profile and change password |
| `src/features/playbooks/` | Playbooks for the eight organization types, generated from the canvas TYPES |
| `src/features/tools/` | Tools screen per organization type: scenarios, scenario sheet with fields and checklist, site rules with the live "Right now" row |
| `src/features/equipment/` | Equipment passes: list (Out on site, Verified, Issues), new pass, pass with QR, return check with counts, vehicle checks and return photo |
| `src/features/navigation/` | Bottom tabs built from the permission map |
| `src/i18n/` | `t()` helper and English strings (a test fails on hard-coded screen text) |
| `test/` | Jest mocks and helpers that start the real app router |
| `scripts/extract-playbooks.js` | Regenerates the playbook data from `design/canvas/Main.dc.html` |
