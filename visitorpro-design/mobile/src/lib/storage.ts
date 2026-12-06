import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Plain device storage for NON-secret preferences only: the last active organization, the
 * onboarding draft and a cached profile for offline start. Tokens never go here (see secureStorage).
 */
export const storageKeys = {
  lastUserId: 'vp.lastUserId',
  lastOrg: (userId: string) => `vp.lastOrg.${userId}`,
  sessionCache: (userId: string) => `vp.sessionCache.${userId}`,
  onboarding: (userId: string, flow: string) => `vp.onboarding.${flow}.${userId}`,
};

export async function readJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function writeJson(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Preferences are best effort; losing one never blocks the user.
  }
}

export async function removeKey(key: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(key);
  } catch {
    // best effort
  }
}
