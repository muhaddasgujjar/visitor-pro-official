/**
 * Mock-only helpers. The admin's join-request screen arrives in Milestone 7; until then these let a
 * reviewer play the admin's part on the same device. Never used when EXPO_PUBLIC_API_URL is set.
 */
import type { Role } from '@/lib/permissions';

import { db } from './db';

export function mockDecideJoinRequest(requestId: string, decision: 'approve' | 'decline', role: Role = 'staff'): boolean {
  const jr = db.current.joinRequests.find((j) => j.id === requestId);
  if (!jr || jr.status !== 'pending') return false;
  jr.status = decision === 'approve' ? 'approved' : 'declined';
  if (jr.status === 'approved') {
    const org = db.current.orgs.find((o) => o.id === jr.orgId);
    db.current.memberships.push({ userId: jr.userId, orgId: jr.orgId, role, siteId: org?.sites[0]?.id ?? null, active: true });
  }
  return true;
}

/** Plays the admin turning off a member's access (UC-04). */
export function mockDisableMember(userId: string, orgId: string): void {
  const m = db.current.memberships.find((x) => x.userId === userId && x.orgId === orgId);
  if (!m) return;
  m.active = false;
  for (const [token, uid] of [...db.current.refreshTokens]) {
    if (uid !== userId) continue;
    db.current.refreshTokens.delete(token);
    db.current.revokedRefreshTokens.set(token, 'member_disabled');
  }
  for (const [token, uid] of [...db.current.accessTokens]) if (uid === userId) db.current.accessTokens.delete(token);
}
