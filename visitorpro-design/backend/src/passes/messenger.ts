import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';

import { ENV, type Env } from '../config/env';
import type { Tx } from '../db/db.service';
import { failsWhatsAppInTests } from '../delivery/transport';
import type { Channel } from './passes.sql';

/**
 * Pass invites to visitors by WhatsApp, SMS or email (UC-06). The message goes to the outbox in the
 * request's own transaction (a request that fails sends nothing); the worker delivers it with retries
 * (B7). A WhatsApp message that cannot be delivered falls back to SMS in the worker, which then
 * records SMS as the pass's delivered_via.
 *
 * The answer says which channel was used. With the memory and console transports WhatsApp fails for
 * numbers ending 0000 (the same test hook as the app's mock server), so that answer already says SMS.
 */
@Injectable()
export class Messenger {
  constructor(@Inject(ENV) private readonly env: Env) {}

  /** Queues the message; returns the channel it is going out on. */
  async send(tx: Tx, orgId: string, channel: Channel, to: { phone: string; email: string | null }, text: string, passId: string | null = null): Promise<Channel> {
    const used: Channel = channel === 'whatsapp' && this.env.MAIL_TRANSPORT !== 'live' && failsWhatsAppInTests(to.phone) ? 'sms' : channel;
    const recipient = used === 'email' ? (to.email ?? '') : to.phone;
    await tx.execute(sql`
      insert into outbox (org_id, kind, channel, recipient, body, pass_id)
      values (${orgId}, 'message', ${used}, ${recipient}, ${text}, ${passId})`);
    return used;
  }
}
