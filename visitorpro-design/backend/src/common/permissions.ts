/**
 * Role permission map (PRD section 2). A copy of mobile/src/lib/permissions.ts; test/permissions.spec.ts
 * fails if this file, the mobile one and x-permissions in docs/openapi.yaml differ.
 * Routes name the action they need (@Requires); nothing checks a role name directly.
 */
export const roles = ['admin', 'staff', 'guard'] as const;
export type Role = (typeof roles)[number];

/**
 * full: allowed.
 * own:  allowed but limited (staff see ID images of their own visitors only).
 * none: not allowed.
 */
export type Grant = 'full' | 'own' | 'none';

export const actions = [
  'org.manage',
  'members.manage',
  'visitor.register',
  'request.decide',
  'visit.checkInOut',
  'id.view',
  'equipment.create',
  'equipment.verify',
  'watchlist.edit',
  'watchlist.override',
  'reports.view',
  'audit.read',
  'emergency.start',
  'emergency.mark',
  'emergency.end',
  'equipment.reopen',
  'pass.revoke',
] as const;
export type Action = (typeof actions)[number];

export const PERMISSIONS: Readonly<Record<Action, Readonly<Record<Role, Grant>>>> = {
  // Create or edit organization and policies
  'org.manage': { admin: 'full', staff: 'none', guard: 'none' },
  // Add, disable or remove members by username
  'members.manage': { admin: 'full', staff: 'none', guard: 'none' },
  // Register or pre-book a visitor
  'visitor.register': { admin: 'full', staff: 'full', guard: 'full' },
  // Approve or decline visitor requests
  'request.decide': { admin: 'full', staff: 'full', guard: 'none' },
  // Scan and check in or out
  'visit.checkInOut': { admin: 'full', staff: 'full', guard: 'full' },
  // View a stored ID image. Staff: own visitors only. Guard: at the gate. Every view is audited.
  'id.view': { admin: 'full', staff: 'own', guard: 'full' },
  // Create equipment passes. Guards issue them at the gate (PRD section 5, hotel example).
  'equipment.create': { admin: 'full', staff: 'full', guard: 'full' },
  // Verify equipment returns
  'equipment.verify': { admin: 'full', staff: 'none', guard: 'full' },
  // Edit watchlist
  'watchlist.edit': { admin: 'full', staff: 'none', guard: 'none' },
  // Let a watchlist match in with a written note, which is logged (Milestone 3: guard override).
  'watchlist.override': { admin: 'full', staff: 'none', guard: 'full' },
  // View reports and export. Admin only in Phase 1 (PRD section 11).
  'reports.view': { admin: 'full', staff: 'none', guard: 'none' },
  // Read the audit log
  'audit.read': { admin: 'full', staff: 'none', guard: 'none' },
  // Start emergency roll call
  'emergency.start': { admin: 'full', staff: 'none', guard: 'full' },
  // Mark people safe during a roll call: anyone in the organization (hosts account for their guests).
  'emergency.mark': { admin: 'full', staff: 'full', guard: 'full' },
  // End an emergency and close the roll call (Milestone 5: admin only).
  'emergency.end': { admin: 'full', staff: 'none', guard: 'none' },
  // Re-open a closed equipment pass (Verified or Issue); always audited.
  'equipment.reopen': { admin: 'full', staff: 'none', guard: 'none' },
  // Revoke a gate pass (Milestone 7): admin, the staff member who issued it, or a guard at the gate.
  // A reason is required and every revoke is audited.
  'pass.revoke': { admin: 'full', staff: 'own', guard: 'full' },
};

/** Actions whose every use must write an audit entry, whatever the role (PRD section 9). */
export const AUDITED_ACTIONS: ReadonlySet<Action> = new Set<Action>(['id.view']);

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (roles as readonly string[]).includes(value);
}

export function grantFor(role: Role, action: Action): Grant {
  return PERMISSIONS[action][role];
}

/** True when the role may perform the action at all (fully or limited). */
export function can(role: Role, action: Action): boolean {
  return grantFor(role, action) !== 'none';
}

/** True only when the role has unrestricted access. */
export function canFully(role: Role, action: Action): boolean {
  return grantFor(role, action) === 'full';
}

export function isAudited(action: Action): boolean {
  return AUDITED_ACTIONS.has(action);
}

export function allowedActions(role: Role): Action[] {
  return actions.filter((a) => can(role, a));
}
