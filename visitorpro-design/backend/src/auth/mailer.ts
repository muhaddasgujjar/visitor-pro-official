import { Inject, Injectable, Logger } from '@nestjs/common';

import { MemoryTransport, TRANSPORT, type Transport } from '../delivery/transport';

export type Mail = { to: string; subject: string; text: string; html?: string; at: Date };

/**
 * The password-reset email, sent by the API itself (it belongs to no organization, so it does not
 * go through an organization's outbox). MAIL_TRANSPORT picks memory, console or live (Resend).
 * Reset requests already answer 202 whatever happens, so a failed send is logged (without the
 * address) and the person asks again.
 */
@Injectable()
export class Mailer {
  private readonly log = new Logger('Mailer');

  constructor(@Inject(TRANSPORT) private readonly transport: Transport) {}

  /** What the memory transport kept (tests read it). */
  get outbox(): Mail[] {
    if (!(this.transport instanceof MemoryTransport)) return [];
    return this.transport.sent.flatMap((s) => (s.kind === 'email' ? [{ to: s.to, subject: s.subject, text: s.text, html: s.html, at: s.at }] : []));
  }

  async send(to: string, subject: string, text: string, html?: string): Promise<void> {
    const r = await this.transport.email(to, subject, text, html ? { html } : undefined);
    if (!r.ok) this.log.warn(`A reset email was not sent: ${r.error}`);
  }
}
