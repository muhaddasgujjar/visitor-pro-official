import type { InviteChannel, PassDetail } from '@/api/schema';
import { grantFor, type Role } from '@/lib/permissions';

/**
 * Who may revoke this pass (Milestone 7): admins and guards any active pass, staff only the passes
 * they issued, from the permission map (`pass.revoke` own for staff).
 */
export function canRevoke(role: Role, userId: string | null, pass: Pick<PassDetail, 'status' | 'issuedById'>): boolean {
  if (pass.status !== 'active') return false;
  const grant = grantFor(role, 'pass.revoke');
  if (grant === 'none') return false;
  return grant === 'full' || (!!userId && pass.issuedById === userId);
}

/** A revoke needs a reason the audit log can show: three characters or more. */
export const REVOKE_REASON_MIN = 3;
export function revokeReasonOk(reason: string): boolean {
  return reason.trim().length >= REVOKE_REASON_MIN;
}

/** The channel the resend sheet starts on: how the invite went last time, if it is still offered. */
export function defaultResendChannel(pass: Pick<PassDetail, 'deliveredVia' | 'resendChannels'>): InviteChannel | null {
  if (pass.deliveredVia && pass.resendChannels.includes(pass.deliveredVia)) return pass.deliveredVia;
  return pass.resendChannels[0] ?? null;
}
