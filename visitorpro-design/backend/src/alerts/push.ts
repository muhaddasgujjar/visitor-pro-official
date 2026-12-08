import { Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';

import { can, roles, type Action } from '../common/permissions';
import type { Tx } from '../db/db.service';
import type { PushData } from '../delivery/transport';

export type { PushData };

/**
 * Push notifications to members' phones (devices registered with POST /devices). The push goes to the
 * outbox in the request's transaction, naming the roles it is for; the worker looks up the phones of
 * the organization's active members with those roles when it sends (B7), through Expo's push service.
 */
@Injectable()
export class Push {
  /** Queues a push to every phone of the active members whose role allows the action (everyone when null). */
  async toMembers(tx: Tx, orgId: string, audience: Action | null, title: string, body: string, data: PushData): Promise<void> {
    const allowed = audience ? roles.filter((r) => can(r, audience)) : null;
    const rolesSql = allowed ? sql`array[${sql.join(allowed.map((r) => sql`${r}`), sql`, `)}]::text[]` : sql`null::text[]`;
    await tx.execute(sql`
      insert into outbox (org_id, kind, roles, title, body, data)
      values (${orgId}, 'push', ${rolesSql}, ${title}, ${body}, ${JSON.stringify(data)}::jsonb)`);
  }
}
