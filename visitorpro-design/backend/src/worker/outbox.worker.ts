import { Inject, Injectable, Logger } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import QRCode from 'qrcode';

import { RedisService } from '../common/redis.service';
import { safeError } from '../delivery/safe-error';
import { EVENTS_CHANNEL, type LiveEvent } from '../delivery/events';
import { TRANSPORT, type Channel, type EmailExtra, type PushData, type SendResult, type Transport } from '../delivery/transport';
import { QR_CID, type PassEmail } from '../passes/pass-email';
import type { ReportEmail } from '../reports/report-email';
import { WorkerDb } from './worker-db';


/** After this many tries a row is kept as failed (and no longer tried). */
export const MAX_ATTEMPTS = 6;
/** 30 s, 1, 2, 4, 8 minutes… at most an hour. */
export const backoffSeconds = (attempts: number) => Math.min(30 * 2 ** Math.max(0, attempts - 1), 3600);

type Row = {
  id: string;
  org_id: string;
  kind: 'message' | 'push' | 'event';
  channel: string | null;
  recipient: string | null;
  roles: string[] | null;
  title: string | null;
  body: string;
  data: Record<string, unknown>;
  pass_id: string | null;
  attempts: number;
};

/**
 * Delivers the outbox: messages to visitors, pushes to members' phones, live events to the
 * WebSocket. Rows are claimed with SKIP LOCKED and a lease, so two workers never send the same row,
 * and a worker that dies mid-send leaves the row to be tried again when the lease ends. A row is
 * deleted once sent. Failures are retried with backoff; a permanent failure or the last try marks it
 * failed. A WhatsApp message that cannot be delivered is sent again as SMS (UC-06).
 *
 * Logs carry row ids and provider errors only: never a number, address, token or message text.
 */
@Injectable()
export class OutboxWorker {
  private readonly log = new Logger('Outbox');

  constructor(
    @Inject(WorkerDb) private readonly wdb: WorkerDb,
    @Inject(TRANSPORT) private readonly transport: Transport,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {}

  /** Sends what is due, up to `limit` rows; returns how many rows were handled. */
  async drain(limit = 100): Promise<number> {
    const rows = await this.claim(limit);
    for (const row of rows) {
      try {
        await this.handle(row);
      } catch (e) {
        await this.failed(row, { ok: false, permanent: false, error: safeError(e) });
      }
    }
    return rows.length;
  }

  private async claim(limit: number): Promise<Row[]> {
    return this.wdb.asWorker(async (tx) => {
      const { rows } = await tx.execute(sql`
        update outbox o set locked_until = now() + interval '2 minutes', attempts = o.attempts + 1
        where o.id in (
          select id from outbox
          where failed_at is null and next_at <= now() and (locked_until is null or locked_until < now())
          order by next_at, created_at
          limit ${limit}
          for update skip locked)
        returning o.id, o.org_id, o.kind, o.channel, o.recipient, o.roles, o.title, o.body, o.data, o.pass_id, o.attempts`);
      return rows as unknown as Row[];
    });
  }

  private async handle(row: Row) {
    if (row.kind === 'event') {
      const { audience, ...data } = row.data;
      const event: LiveEvent = { orgId: row.org_id, type: row.channel ?? '', data, audience: audience ?? null };
      await this.redis.client.publish(EVENTS_CHANNEL, JSON.stringify(event));
      return this.done(row);
    }
    if (row.kind === 'push') return this.push(row);
    return this.message(row);
  }

  private async message(row: Row) {
    const channel = row.channel as Channel;
    const to = row.recipient ?? '';
    const result =
      channel === 'email' ? await this.email(row, to)
      : channel === 'sms' ? await this.transport.sms(to, row.body)
      : await this.transport.whatsapp(to, row.body);
    if (result.ok) {
      // A fallback that got through: the pass records the channel the visitor actually has it on.
      if (row.data.fellBack === true && row.pass_id) {
        await this.wdb.inOrg(row.org_id, (tx) =>
          tx.execute(sql`update passes set delivered_via = ${channel} where org_id = ${row.org_id} and id = ${row.pass_id}`),
        );
      }
      return this.done(row);
    }
    if (channel === 'whatsapp' && (result.permanent || row.attempts >= MAX_ATTEMPTS)) {
      this.log.warn(`Outbox ${row.id}: WhatsApp failed (${result.error}); sending by SMS`);
      await this.wdb.asWorker((tx) =>
        tx.execute(sql`
          update outbox set channel = 'sms', attempts = 0, next_at = now(), locked_until = null,
                 body = coalesce(data->>'smsText', body),
                 data = (data - 'smsText') || '{"fellBack": true}'::jsonb, last_error = ${result.error}
          where id = ${row.id}`),
      );
      return;
    }
    await this.failed(row, result);
  }

  /**
   * A pass email carries its HTML card and the QR code as an inline PNG; a report email its summary
   * and the PDF as an attachment; older rows are plain text.
   */
  private async email(row: Row, to: string): Promise<SendResult> {
    const report = row.data.report as ReportEmail | undefined;
    if (report) {
      return this.transport.email(to, report.subject, row.body, {
        html: report.html,
        attachments: [{ filename: report.filename, content: report.pdf, contentType: 'application/pdf' }],
        idempotencyKey: `outbox/${row.id}`,
      });
    }
    const card = row.data.email as PassEmail | undefined;
    if (!card) return this.transport.email(to, 'Your VisitorPro gate pass', row.body, { idempotencyKey: `outbox/${row.id}` });
    const png = await QRCode.toBuffer(card.qr, { type: 'png', width: 440, margin: 2, errorCorrectionLevel: 'M' });
    const extra: EmailExtra = {
      html: card.html,
      inline: [{ filename: 'pass-qr.png', content: png.toString('base64'), contentType: 'image/png', contentId: QR_CID }],
      idempotencyKey: `outbox/${row.id}`,
    };
    return this.transport.email(to, card.subject, row.body, extra);
  }

  private async push(row: Row) {
    const { rows } = await this.wdb.asWorker((tx) =>
      tx.execute(sql`select user_id, token from worker.push_targets(${row.org_id}::uuid, string_to_array(${row.roles?.join(',') ?? null}, ','))`),
    );
    const messages = rows.map((r) => ({ token: String(r.token), title: row.title ?? '', body: row.body, data: row.data as PushData }));
    if (messages.length) {
      const results = await this.transport.push(messages);
      for (const r of results.filter((x) => x.unregistered)) {
        await this.wdb.asWorker((tx) => tx.execute(sql`select worker.forget_device(${r.token})`));
      }
    }
    await this.done(row);
  }

  private async done(row: Row) {
    await this.wdb.asWorker((tx) => tx.execute(sql`delete from outbox where id = ${row.id}`));
  }

  private async failed(row: Row, result: Extract<SendResult, { ok: false }>) {
    const final = result.permanent || row.attempts >= MAX_ATTEMPTS;
    this.log.warn(`Outbox ${row.id} (${row.kind}) try ${row.attempts} failed${final ? ' for good' : ''}: ${result.error}`);
    await this.wdb.asWorker((tx) =>
      tx.execute(sql`
        update outbox set locked_until = null, last_error = ${result.error},
               failed_at = ${final ? sql`now()` : sql`null`},
               next_at = now() + make_interval(secs => ${backoffSeconds(row.attempts)})
        where id = ${row.id}`),
    );
  }
}
