# VisitorPro mobile: security review against PRD section 9

Milestone 8, 6 December 2026. Scope: the mobile app in `mobile/` and the contract its mock server
implements. The backend does not exist yet, so server-side requirements are listed as **Server** with
what the app already does to support them. **Done** means done in the app and covered by a test.

## Requirements

| Area | Requirement (PRD section 9) | Status | Where, and what is left |
| --- | --- | --- | --- |
| Tenant isolation | `org_id` on every row; row-level security; tests that cross-organization reads fail | Done in the app; RLS is Server | Every request carries the active organization; query keys are scoped by organization and the old one's cache is dropped on switch (`src/store/session.ts`, `orgKey`). The mock answers `wrong_org` and tests cover it. Row-level security is for the backend. |
| ID numbers | Encrypted at rest; masked in lists; full value only after an audited reveal | Done | Lists show `·····-·······-4821` only. Reveal calls the audit endpoint (rule 1). **New:** the offline queue (which can hold a walk-in's full ID until it syncs) and the gate list are SQLCipher-encrypted with a random 256-bit key kept in secure storage (`src/lib/dbKey.ts`, `src/lib/encryptedDb.ts`). Server-side per-organization keys are Server. |
| Images | Private bucket, encrypted, 60-second signed URLs, deleted after retention | App side done | Uploads and views use signed URLs only. Photos wait in app documents until uploaded, then are deleted (`dropPhoto`). Retention setting is in Settings (Milestone 7); the deletion job is Server. |
| Transport | TLS 1.2+; certificate pinning | Done (config) | **New:** production builds fail without an `https://` API URL and two or more pins (`app.config.ts`). Pins are applied natively: Android network security config with a pin set and no clear-text traffic; iOS `NSPinnedDomains` with CA identities (`plugins/withCertificatePinning.js`). The real pins can only be filled in once the API host and its CA exist. |
| Passwords | Argon2id; lockout and rate limits; optional 2FA for admins (Phase 2) | App side done | Lockout after five tries (Milestone 2). **New:** forgot password by email: the answer never says whether an account exists, three requests per email per 15 minutes, links last 30 minutes and work once, and a reset ends every session of the account. Hashing is Server; 2FA is Phase 2. |
| Passes | Signed QR token (Ed25519), offline signature check, revocation from the synced list, single-use codes | Partly | Revocation from the gate list (Milestone 7) and single-use codes are done. Phase 1 matches token hashes from the cached gate list, as section 11 says; the Ed25519 offline signature check waits for the backend's key. |
| Audit | Append-only; the app's database role cannot update or delete | Done in the app; DB role is Server | The API has no update or delete for audit entries, and every sensitive action writes one. |
| Consent | Privacy and NDA acceptance stored with the time and the policy version | Done | **New:** registration sends `consentVersion` with the consent, the visitor sees the version, and a test fails if the consent text changes without a new version (`src/features/visitors/consent.ts`). |
| Data rights | Visitor deletion workflow; export on request | Done (backend) | B8: `GET /visitors/{id}/export` and `POST /visitors/{id}/erase`, admin only and audited; erasure keeps visits for counts and deletes ID images and photos. The screens belong with the web dashboard (Phase 2). |
| Device | Screenshot blocking and app-switcher hiding on ID screens; secure storage for tokens | Done | `useSecureScreen` (Android FLAG_SECURE, iOS app-switcher blur). Tokens live only in secure storage, this device, while unlocked. **New:** Android `allowBackup` is off, so app data (the queue) is not copied off the phone. |
| Watchlist | Advisory; a guard override needs a note, which is logged | Done | Milestone 5. |
| Logging | Never log personal data (CLAUDE.md rule 3) | Done | No `console` calls in app code. **New:** crash reports (Sentry, only when `EXPO_PUBLIC_SENTRY_DSN` is set) carry no screenshots, view trees, request bodies or headers. The user is an opaque id only, console breadcrumbs are dropped, URLs lose their query strings, and ID numbers, phone numbers, emails and tokens are removed from messages (`src/lib/crashReporting.ts`, tested). |

## Abuse cases

| Case | What stops it |
| --- | --- |
| A guard copies ID data | Masked lists; each full reveal is audited and limited by role; screenshots and recordings blocked on ID screens; no ID data in the gate list or crash reports. |
| An admin removes the audit trail | No API to change or delete audit entries; the append-only table and DB role are Server. |
| A stolen phone | Tokens in secure storage (device unlock needed). An admin turning off access revokes the tokens at once. **New:** a password reset ends every session. The queue and gate list are encrypted, and their key does not leave the device. Sign-out wipes the gate list and roll call. Still open: a self-service "sign out all devices" (Server and Profile). |
| A forged QR code | The server checks every scan online. Offline, only token hashes from the signed-in gate list match. Ed25519 verification is planned (see Passes). |
| A removed member who still holds a valid token | Disabling a member revokes their access and refresh tokens. The next request returns 401/403 and the app signs out and says why (Milestone 2). Access tokens last 15 minutes at most. |

## Dependencies

`npm audit` (6 Dec 2026) reports 22 moderate findings and no high or critical ones. All come from
`glob` and `minimatch` inside build tools (Expo CLI fingerprinting, the Sentry bundler plugin, Jest).
None is in the app's runtime bundle. The suggested `npm audit fix --force` would downgrade Expo, so it
was not run. Re-check when Expo SDK 58 or Sentry publish patched versions.

## Before the pilot

1. Fill in the EAS environment variables `EXPO_PUBLIC_API_URL`, `API_CERT_PINS` (CA plus backup) and
   `EXPO_PUBLIC_SENTRY_DSN`.
2. Check the pins against the real API from a release build: a wrong pin must fail closed.
3. Have the external security test the PRD risk table asks for.
4. Get legal review of the consent text. A new text needs a new `CONSENT_POLICY_VERSION`.
