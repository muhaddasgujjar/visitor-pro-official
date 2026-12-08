/**
 * Pre-booking rules shared by the invite form and the CSV import. They match the API's checks, so a
 * row the console calls ready is one the server accepts (the server still has the last word).
 */
import type { CreateInviteInput, Host, InviteChannel } from '@/api/schema';
import { isValidEmail, isValidMobile } from '@/lib/validation';

import type { TranslationKey } from '~/i18n';
import { parseCsv } from '~/lib/csv';

export const CHANNELS: InviteChannel[] = ['whatsapp', 'sms', 'email'];
export const BULK_MAX = 200;
/** The API allows a few minutes of slack for a slot picked just before it starts. */
const SLACK_MS = 15 * 60_000;
const MONTH_MS = 31 * 24 * 3_600_000;

export type InviteDraft = {
  name: string;
  phone: string;
  email: string;
  company: string;
  purpose: string;
  /** Local time from a datetime-local input or the CSV: "2026-12-10T14:30" or "2026-12-10 14:30". */
  when: string;
  hostId: string;
  channel: string;
};

export type InviteProblem = { field: keyof InviteDraft; message: TranslationKey; params?: Record<string, string> };

/** A local "YYYY-MM-DD HH:MM" (T or space) as a time, or an ISO time with a zone; null when neither. */
export function parseLocalTime(value: string): Date | null {
  const v = value.trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{1,2}):(\d{2})$/.exec(v);
  if (m) {
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
    // Reject 2026-02-30 and the like, which Date would roll over.
    return d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]) && Number(m[4]) < 24 ? d : null;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(v)) {
    const d = new Date(v);
    return Number.isFinite(d.getTime()) ? d : null;
  }
  return null;
}

export function checkInvite(d: InviteDraft, now = Date.now()): { input: CreateInviteInput | null; problems: InviteProblem[] } {
  const problems: InviteProblem[] = [];
  const email = d.email.trim();
  const channel = d.channel.trim().toLowerCase() as InviteChannel;
  if (!d.name.trim()) problems.push({ field: 'name', message: 'invites.err.name' });
  if (!isValidMobile(d.phone)) problems.push({ field: 'phone', message: 'invites.err.phone' });
  if (email && !isValidEmail(email)) problems.push({ field: 'email', message: 'invites.err.email' });
  if (!CHANNELS.includes(channel)) problems.push({ field: 'channel', message: 'invites.err.channel' });
  else if (channel === 'email' && !email) problems.push({ field: 'email', message: 'invites.err.emailNeeded' });
  if (!d.purpose.trim()) problems.push({ field: 'purpose', message: 'invites.err.purpose' });
  const at = parseLocalTime(d.when);
  if (!at || at.getTime() < now - SLACK_MS || at.getTime() > now + MONTH_MS) problems.push({ field: 'when', message: 'invites.err.when' });
  if (!d.hostId) problems.push({ field: 'hostId', message: 'invites.err.host' });
  if (problems.length) return { input: null, problems };
  return {
    input: {
      name: d.name.trim(),
      phone: d.phone.trim(),
      email: email || undefined,
      company: d.company.trim() || undefined,
      purpose: d.purpose.trim(),
      expectedAt: at!.toISOString(),
      channel,
      hostId: d.hostId,
    },
    problems: [],
  };
}

export const BULK_COLUMNS = ['name', 'phone', 'email', 'company', 'purpose', 'expected_at', 'host', 'channel'] as const;
const REQUIRED = ['name', 'phone', 'purpose', 'expected_at'] as const;

export type BulkRow = { line: number; draft: InviteDraft; input: CreateInviteInput | null; problems: InviteProblem[] };
export type BulkParse = { ok: true; rows: BulkRow[] } | { ok: false; message: TranslationKey; params?: Record<string, string | number> };

/**
 * Reads an import file. Headers are matched without regard to case or spaces; host is a name (or
 * empty for the default host) and channel defaults to WhatsApp.
 */
export function parseBulk(text: string, hosts: Host[], defaultHostId: string, now = Date.now()): BulkParse {
  let table: string[][];
  try {
    table = parseCsv(text);
  } catch (e) {
    return { ok: false, message: 'bulk.readError', params: { reason: e instanceof Error ? e.message : String(e) } };
  }
  const [head, ...body] = table;
  if (!head || body.length === 0) return { ok: false, message: 'bulk.empty' };
  const cols = head.map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
  const missing = REQUIRED.filter((c) => !cols.includes(c));
  if (missing.length) return { ok: false, message: 'bulk.missing', params: { cols: missing.join(', ') } };
  if (body.length > BULK_MAX) return { ok: false, message: 'bulk.tooMany', params: { n: body.length, max: BULK_MAX } };
  const byName = new Map(hosts.map((h) => [h.name.trim().toLowerCase(), h.id]));
  const rows = body.map((cells, i): BulkRow => {
    const get = (c: (typeof BULK_COLUMNS)[number]) => {
      const at = cols.indexOf(c);
      // A leading apostrophe is how spreadsheets keep "+92…" as text.
      return at < 0 ? '' : (cells[at] ?? '').trim().replace(/^'/, '');
    };
    const hostName = get('host');
    const hostId = hostName ? (byName.get(hostName.toLowerCase()) ?? '') : defaultHostId;
    const draft: InviteDraft = {
      name: get('name'),
      phone: get('phone'),
      email: get('email'),
      company: get('company'),
      purpose: get('purpose'),
      when: get('expected_at'),
      hostId,
      channel: get('channel') || 'whatsapp',
    };
    const { input, problems } = checkInvite(draft, now);
    const hostProblem = problems.find((p) => p.field === 'hostId');
    if (hostProblem && hostName) Object.assign(hostProblem, { message: 'bulk.unknownHost', params: { name: hostName } });
    // Line 1 is the header, so the first visitor is on line 2, as a spreadsheet shows it.
    return { line: i + 2, draft, input, problems };
  });
  return { ok: true, rows };
}

/** Runs the invites a few at a time, reporting each result as it lands. */
export async function runPool<T, R>(items: T[], limit: number, work: (item: T, index: number) => Promise<R>, onDone: (index: number, r: PromiseSettledResult<R>) => void) {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      try {
        onDone(i, { status: 'fulfilled', value: await work(items[i]!, i) });
      } catch (reason) {
        onDone(i, { status: 'rejected', reason });
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}
