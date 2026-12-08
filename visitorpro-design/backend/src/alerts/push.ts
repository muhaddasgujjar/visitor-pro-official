import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';

import { can, roles, type Action } from '../common/permissions';
import { ENV, type Env } from '../config/env';
import type { Tx } from '../db/db.service';

/** What a notification opens in the app (mobile src/api/schema.ts PushData). */
export type PushData = { url: string; orgId: string; alertId?: string; type?: string };
export type PushMessage = { userId: string; token: string; title: string; body: string; data: PushData; at: Date };

/**
 * Push notifications to members' phones (devices registered with POST /devices). B4 has the same
 * two transports as the Mailer (MAIL_TRANSPORT): memory (tests read the outbox) and console (local
 * development). Real delivery through Expo's push service, with retries, is a BullMQ worker in B7.
 *
 * Tokens of other members are read only through account.org_push_targets: active members of the
 * request's organization, and only when the caller is one too.
 */
@Injectable()
export class Push {
  readonly outbox: PushMessage[] = [];

  constructor(@Inject(ENV) private readonly env: Env) {}

  /** Pushes to every phone of the organization's active members whose role allows the action (everyone when null). */
  async toMembers(tx: Tx, audience: Action | null, title: string, body: string, data: PushData): Promise<number> {
    const allowed = audience ? roles.filter((r) => can(r, audience)) : null;
    const rolesSql = allowed ? sql`array[${sql.join(allowed.map((r) => sql`${r}`), sql`, `)}]::text[]` : sql`null::text[]`;
    const { rows } = await tx.execute(sql`select user_id, token from account.org_push_targets(${rolesSql})`);
    for (const r of rows) this.deliver({ userId: String(r.user_id), token: String(r.token), title, body, data, at: new Date() });
    return rows.length;
  }

  private deliver(p: PushMessage) {
    if (this.env.MAIL_TRANSPORT === 'console') {
      // Never the token itself in the output: the last four characters are enough to tell phones apart.
      process.stdout.write(`\n--- push to …${p.token.slice(-4)}: ${p.title}\n${p.body}\n${p.data.url}\n---\n`);
      return;
    }
    this.outbox.push(p);
    if (this.outbox.length > 200) this.outbox.shift();
  }
}
