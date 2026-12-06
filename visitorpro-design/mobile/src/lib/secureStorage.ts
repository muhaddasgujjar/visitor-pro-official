import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import type { AuthTokens } from '@/api/schema';

/**
 * The only place tokens are stored (CLAUDE.md rule 3): the iOS Keychain / Android Keystore through
 * expo-secure-store, readable only while the device is unlocked and never backed up to another device.
 *
 * The web build (a preview target) has no secure storage: expo-secure-store ships an empty web module.
 * There, tokens live in memory only, so they never reach localStorage; a reload asks to sign in again.
 */
const ACCESS = 'vp.accessToken';
const REFRESH = 'vp.refreshToken';
const options: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

type Store = {
  get: (key: string) => Promise<string | null>;
  set: (key: string, value: string) => Promise<void>;
  remove: (key: string) => Promise<void>;
};

const secure: Store = {
  get: (key) => SecureStore.getItemAsync(key, options),
  set: (key, value) => SecureStore.setItemAsync(key, value, options),
  remove: (key) => SecureStore.deleteItemAsync(key, options),
};

function memoryStore(): Store {
  const data = new Map<string, string>();
  return {
    get: async (key) => data.get(key) ?? null,
    set: async (key, value) => void data.set(key, value),
    remove: async (key) => void data.delete(key),
  };
}

/** Secure storage on iOS and Android; memory only where the platform has none (web). */
export const hasSecureStorage = Platform.OS === 'ios' || Platform.OS === 'android';
const store: Store = hasSecureStorage ? secure : memoryStore();

/** Milestone 8: other secrets that must never leave the Keychain / Keystore (the local database key). */
export const secretStorage = {
  get: (key: string) => store.get(key),
  set: (key: string, value: string) => store.set(key, value),
};

export const tokenStorage = {
  async read(): Promise<{ accessToken: string | null; refreshToken: string | null }> {
    const [accessToken, refreshToken] = await Promise.all([store.get(ACCESS), store.get(REFRESH)]);
    return { accessToken, refreshToken };
  },
  async save(tokens: Pick<AuthTokens, 'accessToken' | 'refreshToken'>): Promise<void> {
    await Promise.all([store.set(ACCESS, tokens.accessToken), store.set(REFRESH, tokens.refreshToken)]);
  },
  async clear(): Promise<void> {
    await Promise.all([store.remove(ACCESS), store.remove(REFRESH)]);
  },
};
