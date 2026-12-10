import { createHmac, timingSafeEqual } from 'node:crypto';

import { formatWindow } from './pass-email';

/**
 * The pass card link that WhatsApp and SMS invites carry, so the visitor gets the QR code on those
 * channels too: a WhatsApp link opened from the staff phone can only hold text, and a link to this
 * page shows the QR as its preview.
 *
 * The link names the organization and the pass and is signed with a key derived from JWT_SECRET,
 * so a pass id alone cannot be turned into a link, and nobody can walk through other passes. The
 * QR token itself never appears in the URL (access logs). The page shows a pass only while it is
 * active and not yet past its end; afterwards it says the pass is no longer valid.
 */
const SIG_BYTES = 12;

function uuidBytes(id: string): Buffer {
  return Buffer.from(id.replace(/-/g, ''), 'hex');
}

function uuidFrom(b: Buffer): string {
  const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function sign(secret: string, ids: Buffer): Buffer {
  return createHmac('sha256', `pass-card:${secret}`).update(ids).digest().subarray(0, SIG_BYTES);
}

/** The card token: org id, pass id and signature, base64url (59 characters). */
export function passCardToken(secret: string, orgId: string, passId: string): string {
  const ids = Buffer.concat([uuidBytes(orgId), uuidBytes(passId)]);
  return Buffer.concat([ids, sign(secret, ids)]).toString('base64url');
}

/** The org and pass a card token names, or null when it is malformed or not signed by this server. */
export function readPassCardToken(secret: string, token: string): { orgId: string; passId: string } | null {
  if (!/^[A-Za-z0-9_-]{40,80}$/.test(token)) return null;
  const raw = Buffer.from(token, 'base64url');
  if (raw.length !== 32 + SIG_BYTES) return null;
  const ids = raw.subarray(0, 32);
  if (!timingSafeEqual(raw.subarray(32), sign(secret, ids))) return null;
  return { orgId: uuidFrom(ids.subarray(0, 16)), passId: uuidFrom(ids.subarray(16)) };
}

export function passCardUrl(base: string, token: string): string {
  return `${base.replace(/\/+$/, '')}/p/${token}`;
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export type PassCardView = {
  orgName: string;
  visitorName: string;
  number: string;
  validFrom: string;
  validTo: string;
  siteName: string;
  hostName: string | null;
  timeZone: string;
};

const page = (title: string, body: string, head = '') => `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(title)}</title>${head}</head>
<body style="margin:0;min-height:100vh;background:#0F1B3D;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box">
${body}
</body></html>`;

/** The pass card page. qrUrl is the PNG's absolute URL, also the link preview image. */
export function passCardHtml(v: PassCardView, qrUrl: string): string {
  const rows: [string, string][] = [
    ['Pass', v.number],
    ['When', formatWindow(v.validFrom, v.validTo, v.timeZone)],
    ['Where', v.siteName],
    ...(v.hostName ? [['Meeting', v.hostName] as [string, string]] : []),
  ];
  const detail = rows
    .filter(([, x]) => x)
    .map(([k, x]) => `<tr><td style="padding:6px 0;color:#64748b;font-size:14px;width:84px;vertical-align:top">${esc(k)}</td><td style="padding:6px 0;color:#0f172a;font-size:14px;font-weight:600">${esc(x)}</td></tr>`)
    .join('');
  const title = `Visitor pass ${v.number}: ${v.orgName}`;
  const head = `<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="Show this QR code at the gate."><meta property="og:image" content="${esc(qrUrl)}"><meta property="og:image:width" content="600"><meta property="og:image:height" content="600">`;
  return page(
    title,
    `<div style="width:100%;max-width:380px;background:#fff;border-radius:24px;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.35)">
  <div style="background:linear-gradient(135deg,#3B6BFF,#1238B5);padding:20px 24px;color:#fff">
    <div style="font-size:13px;opacity:.8;letter-spacing:.04em;text-transform:uppercase">${esc(v.orgName)}</div>
    <div style="font-size:22px;font-weight:700;margin-top:4px">${esc(v.visitorName)}</div>
  </div>
  <div style="padding:24px;text-align:center">
    <img src="${esc(qrUrl)}" alt="QR code for pass ${esc(v.number)}" width="240" height="240" style="display:block;margin:0 auto;border:1px solid #e2e8f0;border-radius:16px;padding:12px;background:#fff">
    <div style="margin-top:12px;color:#047857;font-weight:600;font-size:14px">Show this QR code at the gate</div>
    <table role="presentation" style="width:100%;margin-top:16px;border-top:1px solid #e2e8f0;padding-top:8px;text-align:left">${detail}</table>
  </div>
</div>`,
    head,
  );
}

export function passCardGoneHtml(): string {
  return page(
    'Pass not valid',
    `<div style="max-width:380px;background:#fff;border-radius:24px;padding:32px 24px;text-align:center">
  <div style="font-size:20px;font-weight:700;color:#0f172a">This pass is no longer valid</div>
  <div style="margin-top:8px;color:#64748b;font-size:15px">It was used, cancelled or has expired. Ask your host for a new pass.</div>
</div>`,
  );
}
