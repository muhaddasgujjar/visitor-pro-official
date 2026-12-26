import type { Metadata } from 'next';

import { Shell } from '~/components/shell';
import { WalkIn } from '~/features/walk-in/walk-in';
import { t } from '~/i18n';

export const metadata: Metadata = { title: t('walkIn.title') };

export default function RegisterPage() {
  return (
    <Shell title={t('walkIn.title')} needs="visitor.register">
      <WalkIn />
    </Shell>
  );
}
