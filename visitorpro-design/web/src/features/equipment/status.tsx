import type { EquipmentPass, EquipmentStatus } from '@/api/schema';

import { Tag } from '~/components/ui';
import { t } from '~/i18n';

const TONE: Record<EquipmentStatus, 'primary' | 'success' | 'danger'> = { out_on_site: 'primary', verified: 'success', issue: 'danger' };

export function EquipmentStatusTag({ status }: { status: EquipmentStatus }) {
  return <Tag tone={TONE[status]}>{t(`equipment.status.${status}`)}</Tag>;
}

/** "Speakers ×4, Cables ×20" */
export function itemSummary(p: Pick<EquipmentPass, 'items'>): string {
  return p.items.map((i) => `${i.name} ×${i.qtyExpected}`).join(', ');
}
