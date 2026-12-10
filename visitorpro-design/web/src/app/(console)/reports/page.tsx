import type { Metadata } from 'next';

import { Shell } from '~/components/shell';
import { Reports } from '~/features/reports/reports';
import { t } from '~/i18n';

export const metadata: Metadata = { title: t('reports.title') };

export default function ReportsPage() {
  return (
    <Shell title={t('reports.title')} needs="reports.view">
      <Reports />
    </Shell>
  );
}
