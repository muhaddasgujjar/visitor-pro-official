import type { ShareMessage } from '@/api/schema';

/**
 * Links that open a WhatsApp or SMS invite ready to send (server setting PHONE_MESSAGES=device).
 * Plain functions with no React Native import, so the web console uses them too.
 */

/** Digits for wa.me, in international form. A local Pakistani number (0300…) gets the 92 country code. */
export function internationalDigits(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  if (phone.trim().startsWith('+')) return digits;
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('0')) return `92${digits.slice(1)}`;
  return digits;
}

/** The link that opens the message. `os` picks the SMS form: iOS reads the body after "&", others after "?". */
export function shareUrl(share: ShareMessage, os: string): string {
  const text = encodeURIComponent(share.text);
  const digits = internationalDigits(share.phone);
  // wa.me opens the WhatsApp app when it is installed (WhatsApp Web otherwise); no URL-scheme permission needed.
  if (share.channel === 'whatsapp') return `https://wa.me/${digits}?text=${text}`;
  return `sms:+${digits}${os === 'ios' ? '&' : '?'}body=${text}`;
}
