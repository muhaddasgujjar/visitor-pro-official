import type { DbPush } from './db';

/**
 * Where the mock server's pushes go. The server records every push in db.pushes; the app sets
 * `deliver` (src/features/alerts/push.ts) to show the ones meant for this phone as local
 * notifications, which is how a real push looks on the device. Tests read db.pushes and fire taps
 * through the expo-notifications mock.
 */
export const pushTransport: { deliver: ((push: DbPush) => void) | null } = { deliver: null };
