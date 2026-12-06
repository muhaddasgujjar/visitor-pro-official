import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';

import { BottomTabs } from '@/components/ui';
import { useUnreadCount } from '@/features/alerts/queries';
import { useRole } from '@/store/session';

import { buildTabs, type TabConfig } from './tabs';

/** The bar after log-in. Which tabs and which center action show comes from the permission map. */
export function AppTabBar({ state, navigateToTab }: BottomTabBarProps) {
  const role = useRole();
  const unread = useUnreadCount().data?.unread ?? 0;
  if (!role) return null;
  const config: TabConfig = buildTabs(role);
  const active = state.routes[state.index]?.name ?? 'home';
  return (
    <BottomTabs
      config={config}
      activeKey={active}
      badges={{ alerts: unread }}
      onTabPress={(name) => {
        const route = state.routes.find((r) => r.name === name);
        if (route) navigateToTab(route.key);
      }}
      onCenterPress={() =>
        // The center button: register a walk-in (desk) or scan a pass (gate).
        router.push(config.center.key === 'register' ? '/register' : '/scan')
      }
    />
  );
}
