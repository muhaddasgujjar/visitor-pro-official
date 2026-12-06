# VisitorPro build instructions for Claude Code

Read docs/PRD.md and the screens in reference-screens/ before writing code. Design tokens are in tokens/. Follow the rules below.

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


---

## Milestones (run one at a time)

Milestone 1 - Foundation: Create the Expo project, theme and design tokens, shared components (Button, Card, Input, Chip, Toggle, BottomTabs with center action, Sheet, Toast with success and warning icons, Avatar), the API client, the mock server, the role permission map, the playbook data for the eight organization types, and CI (lint, type-check, test). Show a component gallery screen.

Milestone 2 - Accounts and organizations: Splash, welcome, sign up, log in, the multi-step onboarding (profile, organization name and type, size, first site, policies), organization switcher, join with organization code, profile and sign out. Resume onboarding where the user stopped. Persist the session in secure storage with refresh-token rotation.

Milestone 3 - Visitors: Home with live on-site card and role-aware quick actions, visitor list with search and filters (All, On site, Expected, Left), visitor detail with timeline, walk-in registration (name, phone, company, host, purpose, ID capture, photo when required, consent), check-in and check-out.

Milestone 4 - Pre-booking and passes: Pre-register with day, time and channel (WhatsApp, SMS, email), gate passes list and detail with QR, scan screen with camera, manual code entry and clear result states (valid, expired, wrong site, blocked).

Milestone 5 - Requests, alerts, watchlist, emergency: Requests list with approve and decline, alerts list with read state and push handling, watchlist add and remove with reason and screening at check-in, emergency roll call with Safe and Not yet, alert security and export.

Milestone 6 - Vehicle and equipment passes and playbooks: Tools screen per organization type with scenarios, scenario sheet with its fields and checklist, equipment pass list (Out on site, Verified, Issues), new pass (driver, CNIC, phone, plate, vehicle type, people, helper, purpose, direction, items with quantities, entry photos per policy), pass with QR, return check (count items, three vehicle checks, return photo per policy, note required on mismatch), status Verified or Issue.

Milestone 7 - Admin: Team management by username (add, role, site, disable, remove; the last admin cannot be removed), reports (daily, weekly, monthly, PDF export), audit log with filters and CSV export, workspace settings and ID retention, organization screen with photo policy, revoke a pass (admin, the staff member who issued it, or a guard at the gate; a reason is required and an audit entry written; the gate list drops it on the next sync), and resend a pass invite (same channel or another, with an audit entry).

Milestone 8 - Hardening: Forgot password (reset link by email, from the log-in screen), offline queue edge cases, conflict handling on sync, accessibility pass (screen reader labels, contrast, text scaling), performance on a mid-range Android phone, crash reporting, security review against the PRD section 9, and store build configuration with EAS.

