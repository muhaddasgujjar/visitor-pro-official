/**
 * The password-reset email and the page its button opens.
 *
 * Mail apps do not make app links (visitorpro://) clickable and flag them as suspicious, so with
 * PUBLIC_API_URL set the button opens an https page on the API, which hands the token to the app
 * (GET /v1/reset-password). Without it (local development) the button is the app link itself.
 */
const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export const appResetLink = (token: string) => `visitorpro://reset-password?token=${encodeURIComponent(token)}`;

export function resetLink(publicApiUrl: string | undefined, token: string): string {
  return publicApiUrl ? `${publicApiUrl.replace(/\/+$/, '')}/reset-password?token=${encodeURIComponent(token)}` : appResetLink(token);
}

const HEADER = `<tr><td style="background:#1238B5;background-image:linear-gradient(135deg,#3B6BFF,#1238B5);padding:22px 28px">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td style="width:36px;height:36px;background:#ffffff;border-radius:11px;text-align:center;vertical-align:middle;font-size:18px;font-weight:800;color:#2456E8;font-family:Arial,sans-serif">V</td>
    <td style="padding-left:12px;color:#ffffff;font-size:19px;font-weight:700;letter-spacing:-0.2px">VisitorPro</td>
  </tr></table>
</td></tr>`;

export function resetEmail(link: string, minutes: number): { subject: string; text: string; html: string } {
  const subject = 'Reset your VisitorPro password';
  const text = [
    'VisitorPro',
    '',
    'We received a request to reset the password of your VisitorPro account.',
    '',
    `Choose a new password: ${link}`,
    '',
    `The link works once and expires in ${minutes} minutes. Open it on your phone or on a computer.`,
    '',
    'If you did not ask for this, ignore this email: your password stays the same.',
  ].join('\n');
  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${subject}</title></head>
<body style="margin:0;padding:0;background:#f1f5fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
  <div style="display:none;max-height:0;overflow:hidden">Choose a new password for your VisitorPro account. The link expires in ${minutes} minutes.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5fb;padding:24px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #e2e8f0">
        ${HEADER}
        <tr><td style="padding:28px">
          <div style="font-size:21px;font-weight:700;color:#0f172a">Reset your password</div>
          <p style="margin:12px 0 0;color:#475569;font-size:15px;line-height:22px">We received a request to reset the password of your VisitorPro account. Tap the button to choose a new one, on your phone or on a computer.</p>
          <table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0"><tr><td style="background:#2456E8;border-radius:14px">
            <a href="${esc(link)}" style="display:inline-block;padding:14px 26px;color:#ffffff;font-size:16px;font-weight:700;text-decoration:none">Choose a new password</a>
          </td></tr></table>
          <p style="margin:0;color:#64748b;font-size:13px;line-height:20px">The link works once and expires in ${minutes} minutes. If you did not ask for this, ignore this email: your password stays the same.</p>
        </td></tr>
        <tr><td style="padding:16px 28px;border-top:1px solid #e2e8f0;color:#94a3b8;font-size:12px;line-height:18px">You get this email because someone asked to reset a VisitorPro password for this address. VisitorPro never asks for your password by email.</td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
  return { subject, text, html };
}

/**
 * The https page the email button opens. On a phone it tries the app (visitorpro://); when the web
 * console's address is known it also offers the browser reset form, which is the way on a computer
 * or on a phone without the app.
 */
export function resetLandingHtml(token: string, webUrl?: string): string {
  const app = appResetLink(token);
  const web = webUrl ? `${webUrl.replace(/\/+$/, '')}/reset-password?token=${encodeURIComponent(token)}` : null;
  const webButton = web
    ? `<a href="${esc(web)}" style="display:block;margin-top:12px;text-align:center;background:#EEF3FF;color:#1238B5;border-radius:14px;padding:14px;font-weight:700;text-decoration:none">Reset in this browser</a>`
    : '';
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Reset your VisitorPro password</title></head>
<body style="margin:0;min-height:100vh;background:#081436;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box">
  <div style="width:100%;max-width:380px;background:#fff;border-radius:24px;overflow:hidden">
    <div style="background:linear-gradient(135deg,#3B6BFF,#1238B5);padding:20px 24px;color:#fff;font-size:19px;font-weight:700">VisitorPro</div>
    <div style="padding:24px">
      <div style="font-size:20px;font-weight:700;color:#0f172a">Choose a new password</div>
      <p style="color:#475569;font-size:15px;line-height:22px">${web ? 'Open the VisitorPro app, or reset your password right here in the browser.' : 'Opening the VisitorPro app. If it does not open, tap the button on the phone where VisitorPro is installed.'}</p>
      <a href="${esc(app)}" style="display:block;text-align:center;background:#2456E8;color:#fff;border-radius:14px;padding:14px;font-weight:700;text-decoration:none">Open VisitorPro</a>
      ${webButton}
    </div>
  </div>
  <script>if(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)){setTimeout(function(){location.href=${JSON.stringify(app)}},300)}</script>
</body></html>`;
}
