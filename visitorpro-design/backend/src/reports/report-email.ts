/**
 * The scheduled report email (W4): the period's totals against the period before, with the PDF
 * attached. Counts only, no personal data; the organization name is escaped.
 */
import type { Report, ReportRange } from './reports.service';

/** What the outbox keeps (data.report) until the worker sends it; pdf is base64. */
export type ReportEmail = { subject: string; html: string; pdf: string; filename: string };

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const TITLE: Record<ReportRange, string> = { daily: 'Daily report', weekly: 'Weekly report', monthly: 'Monthly report' };

const ROWS: { key: keyof Report['totals']; label: string }[] = [
  { key: 'visitors', label: 'Visitors' },
  { key: 'checkedIn', label: 'Checked in' },
  { key: 'checkedOut', label: 'Checked out' },
  { key: 'pending', label: 'Requests still pending' },
];

/** "9 Dec 2026" for a day, "3 – 9 Dec 2026" for a span; `to` is exclusive. */
export function periodLabel(report: Pick<Report, 'from' | 'to'>, timeZone: string): string {
  const day = new Intl.DateTimeFormat('en-GB', { timeZone, day: 'numeric', month: 'short', year: 'numeric' });
  const first = day.format(new Date(report.from));
  const last = day.format(new Date(Date.parse(report.to) - 1));
  return first === last ? first : `${first} – ${last}`;
}

/** "+3 on the period before", "same as the period before". */
export function change(now: number, before: number): string {
  if (now === before) return 'same as before';
  const d = now - before;
  return `${d > 0 ? '+' : '−'}${Math.abs(d)} on the period before`;
}

export function reportEmail(report: Report, orgName: string, timeZone: string, pdfBase64: string): ReportEmail & { text: string } {
  const period = periodLabel(report, timeZone);
  const subject = `${TITLE[report.range]}: ${orgName}, ${period}`;
  const filename = `visitorpro-${report.range}-${report.from.slice(0, 10)}.pdf`;
  const text = [
    `${TITLE[report.range]} for ${orgName}`,
    period,
    '',
    ...ROWS.map((r) => `${r.label}: ${report.totals[r.key]} (${change(report.totals[r.key], report.previous[r.key])})`),
    '',
    'The full report with the traffic chart is attached as a PDF.',
    'You get this email because an admin of the organization added you to its report schedule.',
  ].join('\n');
  const rows = ROWS.map(
    (r) => `<tr>
      <td style="padding:12px 0;border-top:1px solid #e2e8f0;color:#475569;font-size:15px">${r.label}</td>
      <td style="padding:12px 0;border-top:1px solid #e2e8f0;text-align:right;color:#0f172a;font-size:20px;font-weight:700">${report.totals[r.key]}</td>
      <td style="padding:12px 0 12px 14px;border-top:1px solid #e2e8f0;text-align:right;color:#64748b;font-size:13px;white-space:nowrap">${change(report.totals[r.key], report.previous[r.key])}</td>
    </tr>`,
  ).join('');
  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#f1f5fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5fb;padding:24px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #e2e8f0">
        <tr><td style="background:#1238B5;background-image:linear-gradient(135deg,#3B6BFF,#1238B5);padding:22px 28px">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td style="width:36px;height:36px;background:#ffffff;border-radius:11px;text-align:center;vertical-align:middle;font-size:18px;font-weight:800;color:#2456E8;font-family:Arial,sans-serif">V</td>
            <td style="padding-left:12px;color:#ffffff;font-size:19px;font-weight:700;letter-spacing:-0.2px">VisitorPro</td>
          </tr></table>
        </td></tr>
        <tr><td style="padding:28px">
          <div style="font-size:13px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;color:#2456E8">${TITLE[report.range]}</div>
          <div style="margin-top:6px;font-size:21px;font-weight:700;color:#0f172a">${esc(orgName)}</div>
          <div style="margin-top:4px;color:#64748b;font-size:14px">${esc(period)}</div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:20px">${rows}</table>
          <p style="margin:20px 0 0;color:#475569;font-size:14px;line-height:21px">The full report with the traffic chart is attached as a PDF.</p>
        </td></tr>
        <tr><td style="padding:16px 28px;border-top:1px solid #e2e8f0;color:#94a3b8;font-size:12px;line-height:18px">You get this email because an admin of ${esc(orgName)} added you to its report schedule. An admin can change it under Reports in the VisitorPro web console.</td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
  return { subject, text, html, pdf: pdfBase64, filename };
}
