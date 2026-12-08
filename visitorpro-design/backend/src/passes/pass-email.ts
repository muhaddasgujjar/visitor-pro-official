/**
 * The pass invite email: an HTML card with the pass's QR code, plus the plain text the other channels
 * send. The QR image is attached inline (cid:pass-qr) by the worker: Gmail and Outlook do not show
 * data: images, and a hosted image would need a public URL for the token.
 *
 * Everything that comes from people (names, purpose, site) is escaped.
 */
export type PassEmailInput = {
  orgName: string;
  visitorName: string;
  number: string;
  code: string;
  validFrom: string;
  validTo: string;
  siteName: string;
  hostName: string | null;
  purpose: string;
  timeZone: string;
};

/** What the outbox keeps for an email (in its data column) until the worker sends it. */
export type PassEmail = { subject: string; html: string; qr: string };

/** The content id the HTML points at; the worker attaches the QR PNG under it. */
export const QR_CID = 'pass-qr';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export function formatWindow(fromIso: string, toIso: string, timeZone: string): string {
  const day = new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const time = new Intl.DateTimeFormat('en-GB', { timeZone, hour: 'numeric', minute: '2-digit', hour12: true });
  const from = new Date(fromIso);
  const to = new Date(toIso);
  const sameDay = day.format(from) === day.format(to);
  return sameDay
    ? `${day.format(from)}, ${time.format(from)} to ${time.format(to)}`
    : `${day.format(from)}, ${time.format(from)} to ${day.format(to)}, ${time.format(to)}`;
}

export function passEmailText(i: PassEmailInput): string {
  return `Your visitor pass ${i.number} for ${i.orgName}. Show the QR code at the gate, or give the code ${i.code}.`;
}

export function passEmail(i: PassEmailInput, qrToken: string): PassEmail {
  const when = formatWindow(i.validFrom, i.validTo, i.timeZone);
  const rows: [string, string][] = [
    ['Pass', i.number],
    ['When', when],
    ['Where', i.siteName],
    ...(i.hostName ? [['Meeting', i.hostName] as [string, string]] : []),
    ['Purpose', i.purpose],
  ];
  const detail = rows
    .filter(([, v]) => v)
    .map(
      ([k, v]) => `<tr>
          <td style="padding:6px 0;color:#64748b;font-size:14px;width:96px;vertical-align:top">${esc(k)}</td>
          <td style="padding:6px 0;color:#0f172a;font-size:14px;font-weight:600">${esc(v)}</td>
        </tr>`,
    )
    .join('');
  const digits = i.code.split('').map((d) => `<span style="display:inline-block;margin:0 2px">${esc(d)}</span>`).join('');

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Your visitor pass</title></head>
<body style="margin:0;padding:0;background:#f1f5fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
  <div style="display:none;max-height:0;overflow:hidden">Your pass ${esc(i.number)} for ${esc(i.orgName)}: show the QR code at the gate, or give the code ${esc(i.code)}.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5fb;padding:24px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;background:#ffffff;border-radius:16px;border:1px solid #e2e8f0;overflow:hidden">
        <tr><td style="background:#2453e6;padding:20px 24px;color:#ffffff">
          <div style="font-size:12px;letter-spacing:1px;text-transform:uppercase;opacity:.85">Visitor pass</div>
          <div style="font-size:20px;font-weight:700;margin-top:4px">${esc(i.orgName)}</div>
        </td></tr>
        <tr><td style="padding:24px 24px 8px">
          <p style="margin:0 0 4px;font-size:16px;color:#0f172a">Hello ${esc(i.visitorName)},</p>
          <p style="margin:0;font-size:14px;line-height:1.5;color:#475569">You are expected. Show this QR code at the gate when you arrive.</p>
        </td></tr>
        <tr><td align="center" style="padding:16px 24px">
          <img src="cid:${QR_CID}" width="220" height="220" alt="QR code for pass ${esc(i.number)}" style="display:block;width:220px;height:220px;border:0">
        </td></tr>
        <tr><td align="center" style="padding:0 24px 20px">
          <div style="font-size:13px;color:#64748b">No camera at the gate? Give this code</div>
          <div style="font-size:28px;font-weight:700;letter-spacing:2px;color:#0f172a;margin-top:6px;font-family:Menlo,Consolas,monospace">${digits}</div>
        </td></tr>
        <tr><td style="padding:0 24px 20px">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e2e8f0;padding-top:8px">${detail}</table>
        </td></tr>
        <tr><td style="padding:16px 24px;background:#f8fafc;font-size:12px;line-height:1.5;color:#64748b">
          Bring the ID you registered with. This pass is personal: do not share the code. It works for one entry and stops working if a new pass is sent to you.
        </td></tr>
      </table>
      <div style="font-size:11px;color:#94a3b8;margin-top:12px">Sent by VisitorPro for ${esc(i.orgName)}</div>
    </td></tr>
  </table>
</body>
</html>`;
  return { subject: `Your visitor pass ${i.number} for ${i.orgName}`, html, qr: qrToken };
}
