import type { Metadata } from 'next';

import { Shell } from '~/components/shell';
import { Visitors } from '~/features/visitors/visitors';
import { t } from '~/i18n';

export const metadata: Metadata = { title: t('visitors.title') };

export default function VisitorsPage() {
  return (
    <Shell title={t('visitors.title')} quickActions>
      <Visitors />
    </Shell>
  );
}
