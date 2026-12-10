import type { Metadata } from 'next';

import { Shell } from '~/components/shell';
import { SettingsPage } from '~/features/settings/settings';
import { t } from '~/i18n';

export const metadata: Metadata = { title: t('settings.title') };

export default function Settings() {
  return (
    <Shell title={t('settings.title')} needs="org.manage">
      <SettingsPage />
    </Shell>
  );
}
