import { Inject, Injectable } from '@nestjs/common';

import { ENV, type Env } from '../config/env';

export type Mail = { to: string; subject: string; text: string; at: Date };

/**
 * Outgoing email. B1 has two transports: memory (tests read the outbox) and console (local
 * development: the message goes straight to stdout, never through the logger, and env validation
 * refuses it in production). The real provider (Resend) is a BullMQ worker in B7.
 */
@Injectable()
export class Mailer {
  readonly outbox: Mail[] = [];

  constructor(@Inject(ENV) private readonly env: Env) {}

  async send(to: string, subject: string, text: string): Promise<void> {
    const mail = { to, subject, text, at: new Date() };
    if (this.env.MAIL_TRANSPORT === 'console') {
      process.stdout.write(`\n--- mail to ${to}: ${subject}\n${text}\n---\n`);
      return;
    }
    this.outbox.push(mail);
    if (this.outbox.length > 100) this.outbox.shift();
  }
}
