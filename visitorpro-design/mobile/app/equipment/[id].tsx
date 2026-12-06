import { useLocalSearchParams } from 'expo-router';

import { EquipmentDetailScreen } from '@/features/equipment/EquipmentDetailScreen';

export default function EquipmentRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <EquipmentDetailScreen id={id} />;
}
