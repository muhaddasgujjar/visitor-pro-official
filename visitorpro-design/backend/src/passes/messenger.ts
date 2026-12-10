import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';

import { ENV, type Env } from '../config/env';
import type { Tx } from '../db/db.service';
import { failsWhatsAppInTests } from '../delivery/transport';
import type { PassEmail } from './pass-email';
import type { VisitorText } from './pass-message';
import type { Channel } from './passes.sql';

/** A message the staff member's own phone sends (PHONE_MESSAGES=device). Holds the one-time code: never logged or stored. */
export type ShareMessage = { channel: 'whatsapp' | 'sms'; phone: string; text: string };
export type Sent = { via: Channel; share: ShareMessage | null };

/**
 * Pass invites to visitors by WhatsApp, SMS or email (UC-06). The message goes to the outbox in the
 * request's own transaction (a request that fails sends nothing); the worker delivers it with retries
 * (B7). A WhatsApp message that cannot be delivered falls back to SMS in the worker, which then
 * records SMS as the pass's delivered_via.
 *
 * An email about a pass carries an HTML card with its QR code (pass-email.ts), kept in the outbox
 * row's data until the worker sends it; the row is deleted once sent.
 *
 * The answer says which channel was used. With the memory and console transports WhatsApp fails for
 * numbers ending 0000 (the same test hook as the app's mock server), so that answer already says SMS.
 */
@Injectable()
export class Messenger {
  constructor(@Inject(ENV) private readonly env: Env) {}

  /**
   * Queues the message and returns the channel it is going out on, plus, when PHONE_MESSAGES is
   * device, the WhatsApp or SMS message for the caller's phone to send (nothing is queued for it).
   */
  async send(
    tx: Tx,
    orgId: string,
    channel: Channel,
    to: { phone: string; email: string | null },
    text: string | VisitorText,
    passId: string | null = null,
    email: PassEmail | null = null,
  ): Promise<Sent> {
    const forms: VisitorText = typeof text === 'string' ? { whatsapp: text, sms: text } : text;
    if (channel !== 'email' && this.env.PHONE_MESSAGES === 'device') {
      return { via: channel, share: { channel, phone: to.phone.replace(/\s/g, ''), text: forms[channel] } };
    }
    const used: Channel = channel === 'whatsapp' && this.env.MAIL_TRANSPORT !== 'live' && failsWhatsAppInTests(to.phone) ? 'sms' : channel;
    const recipient = used === 'email' ? (to.email ?? '') : to.phone;
    // Email's plain-text part is the SMS form; WhatsApp keeps the SMS form for its fallback.
    const body = used === 'whatsapp' ? forms.whatsapp : forms.sms;
    const data = used === 'email' && email ? { email } : used === 'whatsapp' && forms.sms !== forms.whatsapp ? { smsText: forms.sms } : {};
    await tx.execute(sql`
      insert into outbox (org_id, kind, channel, recipient, body, pass_id, data)
      values (${orgId}, 'message', ${used}, ${recipient}, ${body}, ${passId}, ${JSON.stringify(data)}::jsonb)`);
    return { via: used, share: null };
  }
}
