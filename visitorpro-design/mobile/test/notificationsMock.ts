/**
 * expo-notifications on Jest: permission, push token, local notifications (the mock server's pushes
 * land here through the delivery transport) and taps. Tests drive it with the helpers below.
 */
type Data = Record<string, unknown>;
type Content = { title: string | null; body: string | null; data: Data };
type Notification = { date: number; request: { identifier: string; content: Content; trigger: null } };
type Response = { notification: Notification; actionIdentifier: string };

const state = {
  permission: 'undetermined' as 'granted' | 'denied' | 'undetermined',
  shown: [] as Content[],
  received: new Set<(n: Notification) => void>(),
  tapped: new Set<(r: Response) => void>(),
  last: null as Response | null,
  handler: null as unknown,
  token: 'ExponentPushToken[test-phone]',
};

let seq = 0;
const notification = (content: Partial<Content>): Notification => ({
  date: Date.now(),
  request: { identifier: `n-${++seq}`, content: { title: content.title ?? null, body: content.body ?? null, data: content.data ?? {} }, trigger: null },
});
const response = (content: Partial<Content>): Response => ({ notification: notification(content), actionIdentifier: 'expo.modules.notifications.actions.DEFAULT' });
const listener = <T,>(set: Set<T>, fn: T) => {
  set.add(fn);
  return { remove: () => void set.delete(fn) };
};

export const notificationsMock = {
  setNotificationHandler: (h: unknown) => void (state.handler = h),
  getPermissionsAsync: async () => ({ status: state.permission, granted: state.permission === 'granted', canAskAgain: state.permission !== 'denied' }),
  requestPermissionsAsync: async () => {
    if (state.permission === 'undetermined') state.permission = 'granted';
    return { status: state.permission, granted: state.permission === 'granted', canAskAgain: false };
  },
  getExpoPushTokenAsync: async () => ({ type: 'expo', data: state.token }),
  scheduleNotificationAsync: async ({ content }: { content: Partial<Content> }) => {
    const n = notification(content);
    state.shown.push(n.request.content);
    state.received.forEach((fn) => fn(n));
    return n.request.identifier;
  },
  addNotificationReceivedListener: (fn: (n: Notification) => void) => listener(state.received, fn),
  addNotificationResponseReceivedListener: (fn: (r: Response) => void) => listener(state.tapped, fn),
  getLastNotificationResponseAsync: async () => state.last,
  getLastNotificationResponse: () => state.last,
  clearLastNotificationResponse: () => void (state.last = null),
};

/** Test helpers. */
export const pushDevice = {
  reset(permission: typeof state.permission = 'undetermined') {
    state.permission = permission;
    state.shown = [];
    state.received.clear();
    state.tapped.clear();
    state.last = null;
  },
  setPermission: (p: typeof state.permission) => void (state.permission = p),
  /** Notifications shown on this phone (foreground banners and the list). */
  shown: () => state.shown,
  /** The member taps a notification while the app runs. */
  tap: (data: Data, title = 'Alert') => state.tapped.forEach((fn) => fn(response({ title, data }))),
  /** The app was closed; a tap on this notification opens it. */
  openedFrom: (data: Data, title = 'Alert') => void (state.last = response({ title, data })),
  token: () => state.token,
  listeners: () => ({ received: state.received.size, tapped: state.tapped.size }),
};
