import { Inject, Injectable } from '@nestjs/common';

import { ENV, type Env } from '../config/env';
import type { Channel } from './passes.sql';

export type Message = { channel: Channel; to: string; text: string; at: Date };

/**
 * Pass invites to visitors by WhatsApp, SMS or email (UC-06). B3 has the same two transports as the
 * Mailer (MAIL_TRANSPORT): memory (tests read the outbox) and console (local development; refused in
 * production). The real providers, with retries, are BullMQ workers in B7.
 *
 * A failed WhatsApp delivery falls back to SMS, and the answer says which channel was used. These
 * transports fail WhatsApp for numbers ending 0000, the same test hook the app's mock server uses.
 */
@Injectable()
export class Messenger {
  readonly outbox: Message[] = [];

  constructor(@Inject(ENV) private readonly env: Env) {}

  /** Sends on the channel asked for (or SMS after a failed WhatsApp); returns the channel used. */
  async send(channel: Channel, to: { phone: string; email: string | null }, text: string): Promise<Channel> {
    let used = channel;
    if (channel === 'whatsapp' && !this.deliver('whatsapp', to.phone, text)) used = 'sms';
    if (used === 'sms') this.deliver('sms', to.phone, text);
    if (used === 'email') this.deliver('email', to.email ?? '', text);
    return used;
  }

  private deliver(channel: Channel, to: string, text: string): boolean {
    if (channel === 'whatsapp' && to.replace(/\s/g, '').endsWith('0000')) return false;
    if (this.env.MAIL_TRANSPORT === 'console') {
      process.stdout.write(`\n--- ${channel} to ${to}\n${text}\n---\n`);
      return true;
    }
    this.outbox.push({ channel, to, text, at: new Date() });
    if (this.outbox.length > 100) this.outbox.shift();
    return true;
  }
}
