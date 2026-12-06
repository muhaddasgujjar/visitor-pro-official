import * as Notifications from 'expo-notifications';
import { usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import type { PushData } from '@/api/schema';
import { switchOrg } from '@/features/auth/session';
import { useSessionStore } from '@/store/session';

import { attachMockDelivery, configureForegroundBanner, dataOf, openFromPush, pushSupported, readPermission, refreshFromPush, registerDevice } from './push';

/** Mounted once at the root: push listeners, the cold-start tap and device registration. */
export function PushManager() {
  const status = useSessionStore((s) => s.status);
  const userId = useSessionStore((s) => s.user?.id ?? null);
  const path = usePathname();
  // The tap that opened the app from closed waits until the session is restored and the start
  // redirect is done (the app has left the index route); signed out, it waits as the pending link.
  const coldStart = useRef<Partial<PushData> | null>(null);
  const [coldStartSeen, setColdStartSeen] = useState(false);

  useEffect(() => {
    if (!pushSupported()) return;
    configureForegroundBanner();
    const detach = attachMockDelivery();
    const received = Notifications.addNotificationReceivedListener((n) => refreshFromPush(dataOf(n)));
    const tapped = Notifications.addNotificationResponseReceivedListener((r) => {
      void openFromPush(dataOf(r.notification), switchOrg);
      Notifications.clearLastNotificationResponse();
    });
    Notifications.getLastNotificationResponseAsync()
      .then((r) => {
        if (!r) return;
        Notifications.clearLastNotificationResponse();
        coldStart.current = dataOf(r.notification) ?? {};
        setColdStartSeen(true);
      })
      .catch(() => undefined);
    return () => {
      detach();
      received.remove();
      tapped.remove();
    };
  }, []);

  useEffect(() => {
    const data = coldStart.current;
    if (!coldStartSeen || !data || status === 'restoring' || (status === 'signedIn' && path === '/')) return;
    coldStart.current = null;
    void openFromPush(data, switchOrg);
  }, [coldStartSeen, status, path]);

  // Signed in: register this phone for the member when notifications are already allowed.
  useEffect(() => {
    if (status !== 'signedIn' || !userId || !pushSupported()) return;
    readPermission()
      .then((p) => (p === 'granted' ? registerDevice() : undefined))
      .catch(() => undefined);
  }, [status, userId]);

  return null;
}
