import type { InviteChannel, PassStatus, PassStatusFilter } from '@/api/schema';
import type { TranslationKey } from '@/i18n';
import type { ColorName } from '@/theme';

export const PASS_FILTERS: readonly PassStatusFilter[] = ['active', 'used', 'expired', 'revoked', 'all'];

export const passFilterLabel: Record<PassStatusFilter, TranslationKey> = {
  all: 'passes.filter.all',
  active: 'passes.filter.active',
  used: 'passes.filter.used',
  expired: 'passes.filter.expired',
  revoked: 'passes.filter.revoked',
};

export const passTone: Record<PassStatus, { label: TranslationKey; bg: ColorName; fg: ColorName }> = {
  active: { label: 'passes.status.active', bg: 'successSoft', fg: 'success' },
  used: { label: 'passes.status.used', bg: 'neutralSoft', fg: 'inkSoft' },
  expired: { label: 'passes.status.expired', bg: 'warningSoft', fg: 'warning' },
  revoked: { label: 'passes.status.revoked', bg: 'dangerSoft', fg: 'danger' },
};

export const channelLabel: Record<InviteChannel, TranslationKey> = {
  whatsapp: 'prebook.channel.whatsapp',
  sms: 'prebook.channel.sms',
  email: 'prebook.channel.email',
};
