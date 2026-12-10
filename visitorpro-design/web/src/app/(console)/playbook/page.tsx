import type { Metadata } from 'next';

import { Shell } from '~/components/shell';
import { PlaybookEditor } from '~/features/playbook/playbook';
import { t } from '~/i18n';

export const metadata: Metadata = { title: t('playbook.title') };

export default function PlaybookPage() {
  return (
    <Shell title={t('playbook.title')} needs="org.manage">
      <PlaybookEditor />
    </Shell>
  );
}
