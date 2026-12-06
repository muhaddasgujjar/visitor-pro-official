import type { Member } from '@/api/schema';
import type { TranslationKey } from '@/i18n';
import { roles, type Role } from '@/lib/permissions';

/** What each role does, under the role chips of the add-member sheet (canvas BLURB). */
export const ROLE_BLURB: Readonly<Record<Role, TranslationKey>> = {
  admin: 'team.blurb.admin',
  staff: 'team.blurb.staff',
  guard: 'team.blurb.guard',
};

export const ROLE_LABEL: Readonly<Record<Role, TranslationKey>> = {
  admin: 'roles.admin',
  staff: 'roles.staff',
  guard: 'roles.guard',
};

/** Members per role, for the three counters at the top of the Team tab (disabled members included). */
export function countByRole(members: readonly Pick<Member, 'role'>[]): Record<Role, number> {
  const out = { admin: 0, staff: 0, guard: 0 } as Record<Role, number>;
  for (const m of members) out[m.role] += 1;
  return out;
}

/** Admins first, then staff, then guards; by name inside a role. */
export function sortMembers<T extends Pick<Member, 'role' | 'name'>>(members: readonly T[]): T[] {
  return [...members].sort((a, b) => roles.indexOf(a.role) - roles.indexOf(b.role) || a.name.localeCompare(b.name));
}

export type MemberChange = { role?: Role; active?: boolean; remove?: true };

/**
 * Why a change to a member is refused before it is sent, or null when it may go ahead:
 * - `self`: an admin does not change their own role or access here, or remove themselves, so nobody
 *   locks themselves out by accident (another admin can do it).
 * - `lastAdmin`: the organization keeps at least one active admin (the server checks it too).
 */
export function memberChangeProblem(member: Pick<Member, 'userId' | 'role' | 'active'>, change: MemberChange, all: readonly Pick<Member, 'role' | 'active'>[], myUserId: string | null): 'self' | 'lastAdmin' | null {
  if (member.userId === myUserId) return 'self';
  const losesAdmin = member.role === 'admin' && member.active && (change.remove || change.active === false || (change.role !== undefined && change.role !== 'admin'));
  if (!losesAdmin) return null;
  const activeAdmins = all.filter((m) => m.role === 'admin' && m.active).length;
  return activeAdmins < 2 ? 'lastAdmin' : null;
}

/** A username as typed in the add sheet: without a leading @ and spaces, lower case. */
export function normalizeUsername(input: string): string {
  return input.trim().replace(/^@/, '').toLowerCase();
}

/** Usernames are 3 to 30 letters, digits, dots or underscores (the sign-up rule). */
export function isUsername(value: string): boolean {
  return /^[a-z0-9._]{3,30}$/.test(value);
}
