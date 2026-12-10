import type { Metadata } from 'next';

import { Shell } from '~/components/shell';
import { Audit } from '~/features/audit/audit';
import { t } from '~/i18n';

export const metadata: Metadata = { title: t('audit.title') };

export default function AuditPage() {
  return (
    <Shell title={t('audit.title')} needs="audit.read">
      <Audit />
    </Shell>
  );
}
