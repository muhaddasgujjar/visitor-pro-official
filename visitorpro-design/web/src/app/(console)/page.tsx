import type { Metadata } from 'next';

import { Shell } from '~/components/shell';
import { Overview } from '~/features/overview/overview';
import { t } from '~/i18n';

export const metadata: Metadata = { title: t('overview.title') };

export default function OverviewPage() {
  return (
    <Shell title={t('overview.title')} greet quickActions>
      <Overview />
    </Shell>
  );
}
