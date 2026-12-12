/**
 * Mock-only helpers that let a reviewer play another person's part on the same device (the admin
 * deciding a join request, the inbox receiving a reset link). Never used when EXPO_PUBLIC_API_URL is set.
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

/** Milestone 8: the token in the newest reset email sent to an address, as if the user opened it. */
export function mockLatestResetToken(login: string): string | null {
  const typed = login.trim().toLowerCase();
  // A username stands for the account's email.
  const to = typed.includes('@') ? typed : (db.current.users.find((u) => u.username === typed)?.email ?? typed);
  const message = [...db.current.messages].reverse().find((m) => m.to === to && m.channel === 'email' && m.text.includes('reset-password?token='));
  return message?.text.match(/token=([^\s]+)/)?.[1] ?? null;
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
