import { Linking, Platform } from 'react-native';

import type { ShareMessage } from '@/api/schema';

import { shareUrl } from './shareLink';

/**
 * WhatsApp and SMS invites sent from this phone (server setting PHONE_MESSAGES=device): no provider
 * account, the staff member's own WhatsApp or SMS app opens with the visitor's number and the message
 * filled in, and they tap Send. The text holds the one-time code: it is passed to the other app only,
 * never stored or logged.
 */
export async function openShare(share: ShareMessage): Promise<boolean> {
  try {
    await Linking.openURL(shareUrl(share, Platform.OS));
    return true;
  } catch {
    return false;
  }
}
