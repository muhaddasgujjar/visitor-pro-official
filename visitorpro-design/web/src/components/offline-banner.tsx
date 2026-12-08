'use client';

import { useSyncExternalStore } from 'react';

import { t } from '~/i18n';

const subscribe = (cb: () => void) => {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
};

export function OfflineBanner() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  if (online) return null;
  return (
    <p role="status" className="bg-warning-soft px-6 py-2 text-center text-sm font-bold text-warning">
      {t('state.offline')}
    </p>
  );
}
