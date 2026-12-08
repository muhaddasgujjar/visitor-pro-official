import type { Metadata } from 'next';

import { Shell } from '~/components/shell';
import { PreRegistrations } from '~/features/invites/pre-registrations';
import { t } from '~/i18n';

export const metadata: Metadata = { title: t('invites.title') };

export default function PreRegistrationsPage() {
  return (
    <Shell title={t('invites.title')}>
      <PreRegistrations />
    </Shell>
  );
}
