import type { Tx } from '../db/db.service';
import { auditLog } from '../db/schema';

export type AuditType = 'id_access' | 'passes' | 'admin';

export type AuditEntryInput = {
  orgId: string;
  actorId: string;
  action: string;
  type: AuditType;
  targetType: string;
  targetId: string;
  /** Never a full ID number, password or token. */
  summary: string;
};

/** Appends an audit entry in the caller's transaction (the table is append-only for the app role). */
export async function writeAudit(tx: Tx, entry: AuditEntryInput): Promise<void> {
  await tx.insert(auditLog).values(entry);
}
