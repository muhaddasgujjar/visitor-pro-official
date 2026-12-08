import type { Role } from '@/lib/permissions';

/**
 * Who may use the web console (brief: admin and staff; guards work from the mobile app at the gate).
 * The one place a role decides access to the dashboard; what each page shows comes from the
 * permission map (`can` in @/lib/permissions).
 */
const CONSOLE_ROLES: readonly Role[] = ['admin', 'staff'];

export function canUseConsole(role: Role): boolean {
  return CONSOLE_ROLES.includes(role);
}
