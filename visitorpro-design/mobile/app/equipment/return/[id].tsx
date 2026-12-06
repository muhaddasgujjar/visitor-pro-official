import { useLocalSearchParams } from 'expo-router';

import { ReturnCheckScreen } from '@/features/equipment/ReturnCheckScreen';

export default function ReturnCheckRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ReturnCheckScreen id={id} />;
}
