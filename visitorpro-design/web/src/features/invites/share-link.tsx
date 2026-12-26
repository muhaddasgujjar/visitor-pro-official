'use client';

import type { ShareMessage } from '@/api/schema';
import { shareUrl } from '@/lib/shareLink';

import { t } from '~/i18n';

/**
 * The server left WhatsApp or SMS to the sender (PHONE_MESSAGES=device): a link that opens WhatsApp
 * (or WhatsApp Web) or the SMS app with the message filled in. The text holds the one-time code, so
 * it lives only in this link, never in storage.
 */
export function ShareLink({ share, compact = false }: { share: ShareMessage; compact?: boolean }) {
  const label = t(share.channel === 'whatsapp' ? 'share.whatsapp' : 'share.sms');
  return (
    <a
      href={shareUrl(share, 'other')}
      target="_blank"
      rel="noopener noreferrer"
      className={
        compact
          ? 'font-bold text-primary underline underline-offset-2'
          : 'mt-2 inline-flex h-10 items-center rounded-control bg-primary px-4 text-sm font-bold text-white hover:bg-primary-dark'
      }
    >
      {label}
    </a>
  );
}
