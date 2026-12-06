import { Redirect } from 'expo-router';

import { EmptyState, Screen } from '@/components/ui';
import { t } from '@/i18n';
import { useRole } from '@/store/session';

import { canOpenTab, TAB_META, type TabKey } from './tabs';

/** A tab whose screens come in a later milestone. Roles without the permission are sent home. */
export function TabPlaceholder({ tab }: { tab: TabKey }) {
  const role = useRole();
  if (!role) return null;
  if (!canOpenTab(role, tab)) return <Redirect href="/home" />;
  const meta = TAB_META[tab];
  return (
    <Screen tabBarInset title={t(meta.label)} testID={`tab-${tab}`}>
      <EmptyState icon={meta.icon} title={t('states.comingSoonTitle', { name: t(meta.label) })} body={t('states.comingSoonBody')} />
    </Screen>
  );
}
