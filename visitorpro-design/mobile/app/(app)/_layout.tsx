import { Tabs } from 'expo-router/tabs';

import { AppTabBar } from '@/features/navigation/AppTabBar';
import { colors } from '@/theme';

/** Signed-in area. The bar is drawn by AppTabBar from the permission map. */
export default function AppLayout() {
  return (
    <Tabs tabBar={(props) => <AppTabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}>
      <Tabs.Screen name="home" />
      <Tabs.Screen name="visitors" />
      <Tabs.Screen name="passes" />
      <Tabs.Screen name="alerts" />
      <Tabs.Screen name="team" />
      <Tabs.Screen name="reports" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
