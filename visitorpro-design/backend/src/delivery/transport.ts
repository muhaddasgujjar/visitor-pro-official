/**
 * How messages leave (MAIL_TRANSPORT): memory (kept for tests), console (printed to stdout for local
 * development; refused in production) or live (Resend for email, Twilio for SMS and WhatsApp, Expo's
 * push service). The worker calls these; the API itself only sends the password-reset email.
 *
 * Nothing here logs a message body, an address or a push token.
 */
import type { Env } from '../config/env';

export type Channel = 'whatsapp' | 'sms' | 'email';

/** A failure is permanent when sending again cannot help (a bad number, a refused address). */
export type SendResult = { ok: true } | { ok: false; permanent: boolean; error: string };

export type PushData = { url: string; orgId: string; alertId?: string; type?: string };
export type PushOut = { token: string; title: string; body: string; data: PushData };
/** Per phone: unregistered means the token is gone for good (the app was removed). */
export type PushResult = { token: string; ok: boolean; unregistered: boolean };

/** An image the HTML shows with <img src="cid:contentId">; content is base64. */
export type InlineImage = { filename: string; content: string; contentType: string; contentId: string };
/** A file attached to an email (a report PDF); content is base64. */
export type Attachment = { filename: string; content: string; contentType: string };
/** The richer parts of an email: an HTML body (the text stays as its plain-text part), inline images and files. */
export type EmailExtra = { html?: string; inline?: InlineImage[]; attachments?: Attachment[]; idempotencyKey?: string };

export type Sent =
  | { kind: 'email'; to: string; subject: string; text: string; html?: string; inline?: string[]; attachments?: string[]; at: Date }
  | { kind: 'sms' | 'whatsapp'; to: string; text: string; at: Date }
  | { kind: 'push'; token: string; title: string; body: string; data: PushData; at: Date };

export interface Transport {
  email(to: string, subject: string, text: string, extra?: EmailExtra): Promise<SendResult>;
  sms(to: string, text: string): Promise<SendResult>;
  whatsapp(to: string, text: string): Promise<SendResult>;
  push(messages: PushOut[]): Promise<PushResult[]>;
}

/** The test hook the app's mock server uses too: WhatsApp fails for numbers ending 0000. */
export const failsWhatsAppInTests = (phone: string) => phone.replace(/\s/g, '').endsWith('0000');

/** Keeps what was sent (tests read it); the newest 500. */
export class MemoryTransport implements Transport {
  readonly sent: Sent[] = [];

  private keep(s: Sent) {
    this.sent.push(s);
    if (this.sent.length > 500) this.sent.shift();
  }

  async email(to: string, subject: string, text: string, extra?: EmailExtra): Promise<SendResult> {
    this.keep({
      kind: 'email', to, subject, text, html: extra?.html,
      inline: extra?.inline?.map((i) => i.contentId), attachments: extra?.attachments?.map((a) => a.filename), at: new Date(),
    });
    return { ok: true };
  }

  async sms(to: string, text: string): Promise<SendResult> {
    this.keep({ kind: 'sms', to, text, at: new Date() });
    return { ok: true };
  }

  async whatsapp(to: string, text: string): Promise<SendResult> {
    if (failsWhatsAppInTests(to)) return { ok: false, permanent: true, error: 'not on WhatsApp' };
    this.keep({ kind: 'whatsapp', to, text, at: new Date() });
    return { ok: true };
  }

  async push(messages: PushOut[]): Promise<PushResult[]> {
    for (const m of messages) this.keep({ kind: 'push', ...m, at: new Date() });
    return messages.map((m) => ({ token: m.token, ok: true, unregistered: false }));
  }
}

/** Local development: straight to stdout, never through the logger. */
export class ConsoleTransport extends MemoryTransport {
  private print(head: string, text: string) {
    process.stdout.write(`\n--- ${head}\n${text}\n---\n`);
  }

  override async email(to: string, subject: string, text: string, extra?: EmailExtra): Promise<SendResult> {
    this.print(`mail to ${to}: ${subject}`, extra?.html ? `${text}
(plus an HTML version${extra.inline?.length ? ' with the QR code' : ''}${extra.attachments?.length ? `, attached: ${extra.attachments.map((a) => a.filename).join(', ')}` : ''})` : text);
    return super.email(to, subject, text, extra);
  }

  override async sms(to: string, text: string): Promise<SendResult> {
    this.print(`sms to ${to}`, text);
    return super.sms(to, text);
  }

  override async whatsapp(to: string, text: string): Promise<SendResult> {
    const r = await super.whatsapp(to, text);
    if (r.ok) this.print(`whatsapp to ${to}`, text);
    return r;
  }

  override async push(messages: PushOut[]): Promise<PushResult[]> {
    // Never the token itself: the last four characters are enough to tell phones apart.
    for (const m of messages) this.print(`push to …${m.token.slice(-4)}: ${m.title}`, `${m.body}\n${m.data.url}`);
    return super.push(messages);
  }
}

type Fetch = typeof fetch;

/** HTTP status to a result: 4xx other than 408 and 429 will fail the same way again. */
function fromStatus(status: number, what: string): SendResult {
  if (status >= 200 && status < 300) return { ok: true };
  const permanent = status >= 400 && status < 500 && status !== 408 && status !== 429;
  return { ok: false, permanent, error: `${what} answered ${status}` };
}

async function call(fetchFn: Fetch, what: string, url: string, init: RequestInit): Promise<{ status: number; json: unknown }> {
  try {
    const res = await fetchFn(url, { ...init, signal: AbortSignal.timeout(10_000) });
    const json = await res.json().catch(() => null);
    return { status: res.status, json };
  } catch {
    // A timeout or a network error: worth trying again.
    return { status: 0, json: { error: `${what} did not answer` } };
  }
}

/** Resend (email), Twilio (SMS and WhatsApp) and Expo push, over HTTPS. */
export class LiveTransport implements Transport {
  constructor(
    private readonly env: Env,
    private readonly fetchFn: Fetch = fetch,
  ) {}

  async email(to: string, subject: string, text: string, extra?: EmailExtra): Promise<SendResult> {
    const attachments = [
      ...(extra?.inline ?? []).map((i) => ({ filename: i.filename, content: i.content, content_type: i.contentType, content_id: i.contentId })),
      ...(extra?.attachments ?? []).map((a) => ({ filename: a.filename, content: a.content, content_type: a.contentType })),
    ];
    const { status } = await call(this.fetchFn, 'Resend', 'https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
        // A retry after a timeout must not send the email twice.
        ...(extra?.idempotencyKey ? { 'Idempotency-Key': extra.idempotencyKey } : {}),
      },
      body: JSON.stringify({
        from: this.env.MAIL_FROM,
        to: [to],
        subject,
        text,
        ...(extra?.html ? { html: extra.html } : {}),
        ...(attachments?.length ? { attachments } : {}),
      }),
    });
    return status === 0 ? { ok: false, permanent: false, error: 'Resend did not answer' } : fromStatus(status, 'Resend');
  }

  sms(to: string, text: string): Promise<SendResult> {
    return this.twilio(this.env.TWILIO_SMS_FROM!, to, text);
  }

  whatsapp(to: string, text: string): Promise<SendResult> {
    return this.twilio(`whatsapp:${this.env.TWILIO_WHATSAPP_FROM}`, `whatsapp:${to}`, text);
  }

  private async twilio(from: string, to: string, text: string): Promise<SendResult> {
    const sid = this.env.TWILIO_ACCOUNT_SID!;
    const auth = Buffer.from(`${sid}:${this.env.TWILIO_AUTH_TOKEN}`).toString('base64');
    const { status } = await call(this.fetchFn, 'Twilio', `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ From: from, To: to.replace(/\s/g, ''), Body: text }).toString(),
    });
    return status === 0 ? { ok: false, permanent: false, error: 'Twilio did not answer' } : fromStatus(status, 'Twilio');
  }

  /** Expo takes up to 100 messages a request; a ticket per message, in order. */
  async push(messages: PushOut[]): Promise<PushResult[]> {
    const out: PushResult[] = [];
    for (let i = 0; i < messages.length; i += 100) {
      const batch = messages.slice(i, i + 100);
      const { status, json } = await call(this.fetchFn, 'Expo', 'https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(this.env.EXPO_ACCESS_TOKEN ? { Authorization: `Bearer ${this.env.EXPO_ACCESS_TOKEN}` } : {}),
        },
        body: JSON.stringify(batch.map((m) => ({ to: m.token, title: m.title, body: m.body, data: m.data, sound: 'default' }))),
      });
      const tickets = (json as { data?: { status?: string; details?: { error?: string } }[] } | null)?.data;
      if (status !== 200 || !Array.isArray(tickets)) throw new Error(`Expo answered ${status}`);
      batch.forEach((m, k) => {
        const t = tickets[k];
        out.push({ token: m.token, ok: t?.status === 'ok', unregistered: t?.details?.error === 'DeviceNotRegistered' });
      });
    }
    return out;
  }
}

export const TRANSPORT = Symbol('TRANSPORT');

/** Which channels have their provider settings (production requires all of them; see env.ts). */
export function liveChannels(env: Env): { email: boolean; sms: boolean; whatsapp: boolean } {
  const twilio = !!env.TWILIO_ACCOUNT_SID && !!env.TWILIO_AUTH_TOKEN;
  return { email: !!env.RESEND_API_KEY && !!env.MAIL_FROM, sms: twilio && !!env.TWILIO_SMS_FROM, whatsapp: twilio && !!env.TWILIO_WHATSAPP_FROM };
}

/** Development with some providers set: those channels go live, the rest are printed. */
export class MixedTransport implements Transport {
  constructor(
    private readonly live: Transport,
    private readonly fallback: Transport,
    private readonly on: { email: boolean; sms: boolean; whatsapp: boolean },
  ) {}

  email(to: string, subject: string, text: string, extra?: EmailExtra) {
    return (this.on.email ? this.live : this.fallback).email(to, subject, text, extra);
  }

  sms(to: string, text: string) {
    return (this.on.sms ? this.live : this.fallback).sms(to, text);
  }

  whatsapp(to: string, text: string) {
    return (this.on.whatsapp ? this.live : this.fallback).whatsapp(to, text);
  }

  push(messages: PushOut[]) {
    return this.live.push(messages);
  }
}

export function transportFor(env: Env): Transport {
  if (env.MAIL_TRANSPORT === 'live') {
    const on = liveChannels(env);
    if (on.email && on.sms && on.whatsapp) return new LiveTransport(env);
    return new MixedTransport(new LiveTransport(env), new ConsoleTransport(), on);
  }
  if (env.MAIL_TRANSPORT === 'console') return new ConsoleTransport();
  return new MemoryTransport();
}
