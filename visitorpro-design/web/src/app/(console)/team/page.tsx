import type { Metadata } from 'next';

import { Shell } from '~/components/shell';
import { Team } from '~/features/team/team';
import { t } from '~/i18n';

export const metadata: Metadata = { title: t('team.title') };

export default function TeamPage() {
  return (
    <Shell title={t('team.title')} needs="members.manage">
      <Team />
    </Shell>
  );
}
