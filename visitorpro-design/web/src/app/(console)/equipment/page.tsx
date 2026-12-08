import type { Metadata } from 'next';

import { Shell } from '~/components/shell';
import { Equipment } from '~/features/equipment/equipment';
import { t } from '~/i18n';

export const metadata: Metadata = { title: t('equipment.title') };

export default function EquipmentPage() {
  return (
    <Shell title={t('equipment.title')}>
      <Equipment />
    </Shell>
  );
}
