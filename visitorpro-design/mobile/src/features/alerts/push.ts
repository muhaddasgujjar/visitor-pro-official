import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { Platform } from 'react-native';
import { create } from 'zustand';

import { api, newIdempotencyKey, usingMockApi } from '@/api';
import type { DevicePlatform, PushData } from '@/api/schema';
import { canOpen, setPendingHref } from '@/lib/deepLink';
import { queryClient } from '@/lib/queryClient';
import { pushTransport } from '@/mocks/push';
import { useSessionStore } from '@/store/session';

/**
 * Push notifications (expo-notifications). The app never asks for permission on its own: the member
 * turns notifications on from the card on the Alerts screen. Once allowed, the phone's push token is
 * registered with POST /devices after every sign-in and removed with DELETE /devices on sign-out.
 */
export type PushPermission = 'unknown' | 'granted' | 'denied' | 'undetermined' | 'unsupported';
type PushState = { permission: PushPermission; token: string | null };
export const usePushStore = create<PushState>(() => ({ permission: 'unknown', token: null }));

/** Push needs a phone: the web preview and simulators have no push token. */
export const pushSupported = () => Platform.OS !== 'web' && Device.isDevice;

let handlerSet = false;
/** Foreground: show the banner and add it to the list, as when the app is closed. */
export function configureForegroundBanner(): void {
  if (handlerSet) return;
  handlerSet = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

export async function readPermission(): Promise<PushPermission> {
  if (!pushSupported()) {
    usePushStore.setState({ permission: 'unsupported' });
    return 'unsupported';
  }
  const { status } = await Notifications.getPermissionsAsync();
  const permission: PushPermission = status === 'granted' ? 'granted' : status === 'denied' ? 'denied' : 'undetermined';
  usePushStore.setState({ permission });
  return permission;
}

/** The member tapped "Turn on notifications". */
export async function requestPushPermission(): Promise<PushPermission> {
  if (!pushSupported()) return 'unsupported';
  const { status } = await Notifications.requestPermissionsAsync();
  const permission: PushPermission = status === 'granted' ? 'granted' : status === 'denied' ? 'denied' : 'undetermined';
  usePushStore.setState({ permission });
  if (permission === 'granted') await registerDevice();
  return permission;
}

async function pushToken(): Promise<string | null> {
  const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? Constants.easConfig?.projectId;
  try {
    return (await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined)).data;
  } catch {
    // No EAS project yet (development build without push credentials). The mock server delivers
    // pushes on the phone itself, so it gets a token of its own; a real backend gets none.
    return usingMockApi ? `mock-push-${newIdempotencyKey()}` : null;
  }
}

/** Registers this phone for the signed-in member (permission must be granted). Safe to call again. */
export async function registerDevice(): Promise<void> {
  if (useSessionStore.getState().status !== 'signedIn') return;
  const token = usePushStore.getState().token ?? (await pushToken());
  if (!token) return;
  usePushStore.setState({ token });
  const platform: DevicePlatform = Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web';
  await api.devices.register({ token, platform }).catch(() => undefined);
}

/** Sign-out waits this long at most for the server to forget the phone. */
export const UNREGISTER_TIMEOUT_MS = 3_000;

/** Sign-out: this phone must stop receiving the member's alerts. Never fails or holds up the sign-out. */
export async function unregisterDevice(): Promise<void> {
  const { token } = usePushStore.getState();
  if (!token || !useSessionStore.getState().accessToken) return;
  await Promise.race([api.devices.remove(token).catch(() => undefined), new Promise((r) => setTimeout(r, UNREGISTER_TIMEOUT_MS))]);
}

/** The app's data on a notification (url, organization, alert). */
export function dataOf(n: Notifications.Notification): Partial<PushData> | undefined {
  return n.request.content.data as Partial<PushData> | undefined;
}

/** A push arrived (or was tapped): the alert count, lists and emergency status are stale. */
export function refreshFromPush(data: Partial<PushData> | undefined): void {
  const orgId = data?.orgId ?? useSessionStore.getState().orgId;
  void queryClient.invalidateQueries({ queryKey: ['org', orgId, 'alerts'] });
  void queryClient.invalidateQueries({ queryKey: ['org', orgId, 'emergency'] });
  if (data?.type === 'request_decided') void queryClient.invalidateQueries({ queryKey: ['org', orgId, 'visits'] });
}

/**
 * A tap opens the screen in `data.url`. Not signed in yet (cold start, session restoring, signed out):
 * the link waits as the pending deep link and the index route opens it once the member is allowed in
 * (the same path as a pass link). A push for another of the member's organizations switches to it first.
 */
export async function openFromPush(data: Partial<PushData> | undefined, switchOrg: (orgId: string) => Promise<void>): Promise<void> {
  const url = typeof data?.url === 'string' && data.url.startsWith('/') ? data.url : null;
  if (!url) return;
  refreshFromPush(data);
  const s = useSessionStore.getState();
  const signedIn = s.status === 'signedIn';
  if (signedIn && data?.orgId && data.orgId !== s.orgId && s.orgs.some((o) => o.id === data.orgId)) await switchOrg(data.orgId);
  const hasOrg = useSessionStore.getState().orgId !== null;
  if (canOpen(url, { signedIn, hasOrg })) router.push(url as never);
  else setPendingHref(url);
}

/**
 * Mock delivery: the mock server hands every push to this transport; the ones for this phone's token
 * are shown as local notifications, which is what a real push looks like on the device.
 */
export function attachMockDelivery(): () => void {
  if (!usingMockApi) return () => undefined;
  pushTransport.deliver = (p) => {
    if (p.token !== usePushStore.getState().token) return;
    Notifications.scheduleNotificationAsync({ content: { title: p.title, body: p.body, data: p.data }, trigger: null }).catch(() => undefined);
  };
  return () => {
    pushTransport.deliver = null;
  };
}

/** Tests and restarts. */
export function resetPushMemory(): void {
  usePushStore.setState({ permission: 'unknown', token: null });
}
