import { formatWindow, type PassEmailInput } from './pass-email';

/**
 * What visitors get on WhatsApp and SMS. Each message has two forms:
 * - WhatsApp: a branded header, *bold* labels (WhatsApp formatting) and one fact per line.
 * - SMS: plain and short, GSM-7 characters only (no emoji, curly quotes or dashes, which would halve
 *   the length of each SMS part), starting "VisitorPro:" so the visitor knows who wrote.
 * The worker sends the SMS form when a WhatsApp message falls back to SMS.
 */
export type VisitorText = { whatsapp: string; sms: string };

export type PassMessageInput = PassEmailInput & {
  /** The pass card page with the QR code, when PUBLIC_API_URL is set. */
  link: string | null;
  /** The first line after the greeting: why the visitor gets this. */
  lead?: string;
};

const first = (name: string) => name.trim().split(/\s+/)[0] ?? name;
/** SMS keeps to GSM-7: swap the characters that are not in it. */
const gsm = (s: string) =>
  s
    .replace(/[\u00A0\u202F]/g, ' ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^\n\r -~\u00A3\u00A5\u00E8\u00E9\u00F9\u00EC\u00F2\u00C7\u00D8\u00F8\u00C5\u00E5\u00C6\u00E6\u00DF\u00C9\u00C4\u00D6\u00D1\u00DC\u00A7\u00BF\u00E4\u00F6\u00F1\u00FC\u00E0]/g, '');
/** People's text must not switch WhatsApp formatting on or off. */
const plain = (s: string) => s.replace(/[*_~`]/g, '');

export function passMessage(i: PassMessageInput): VisitorText {
  const when = formatWindow(i.validFrom, i.validTo, i.timeZone);
  const lead = i.lead ?? 'Your visitor pass is ready.';
  const rows: [string, string][] = [
    ['Pass', i.number],
    ['When', when],
    ['Where', i.siteName],
    ...(i.hostName ? [['Meeting', i.hostName] as [string, string]] : []),
  ];
  const whatsapp = [
    `*VisitorPro* | ${plain(i.orgName)}`,
    '',
    `Hello ${plain(first(i.visitorName))},`,
    lead,
    '',
    ...rows.filter(([, v]) => v).map(([k, v]) => `*${k}:* ${plain(v)}`),
    '',
    `*Gate code:* ${i.code}`,
    ...(i.link ? [`*QR pass:* ${i.link}`] : []),
    '',
    i.link ? '_Open the QR pass and show it at the gate, or give the code to the guard. Do not share this message._' : '_Give the code to the guard at the gate. Do not share this message._',
  ].join('\n');
  const sms = gsm(
    [
      `VisitorPro: Hello ${first(i.visitorName)}, your pass ${i.number} for ${i.orgName} is ready.`,
      `When: ${when}`,
      `Gate code: ${i.code}`,
      ...(i.link ? [`QR pass: ${i.link}`] : []),
      'Show the QR or code at the gate. Do not share it.',
    ].join('\n'),
  );
  return { whatsapp, sms };
}

export function declinedMessage(orgName: string, visitorName: string, reason: string): VisitorText {
  return {
    whatsapp: [`*VisitorPro* | ${plain(orgName)}`, '', `Hello ${plain(first(visitorName))},`, 'Your visit request was not approved.', '', `*Reason:* ${plain(reason)}`, '', '_Please contact your host if you have questions._'].join('\n'),
    sms: gsm(`VisitorPro: Hello ${first(visitorName)}, your visit request to ${orgName} was not approved. Reason: ${reason}`),
  };
}
