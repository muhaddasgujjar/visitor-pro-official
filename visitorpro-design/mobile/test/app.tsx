/// <reference types="node" />
import AsyncStorage from '@react-native-async-storage/async-storage';
import path from 'path';
import { renderRouter } from 'expo-router/testing-library';

import { MOCK_PASSWORD, resetDb } from '@/mocks/db';
import { resetDatabaseKeyMemory } from '@/lib/dbKey';
import { queryClient } from '@/lib/queryClient';
import { initialSessionState, useSessionStore } from '@/store/session';
import { signIn } from '@/features/auth/session';
import { resetGateMemory } from '@/offline/gateList';
import { resetQueueMemory } from '@/offline/queue';
import { resetPushMemory } from '@/features/alerts/push';
import { pushTransport } from '@/mocks/push';
import { pushDevice } from './notificationsMock';

import { setOnline } from './network';
import { wipeSqlite } from './sqliteMock';

import { secureStoreData } from './secureStoreMock';

export const APP_DIR = path.resolve(__dirname, '../app');

/** A fresh device: empty mock database, empty secure store and AsyncStorage, no session. */
export async function freshDevice() {
  resetDb();
  secureStoreData.clear();
  wipeSqlite();
  resetDatabaseKeyMemory();
  resetQueueMemory();
  resetGateMemory();
  resetPushMemory();
  pushDevice.reset();
  pushTransport.deliver = null;
  setOnline(true);
  await AsyncStorage.clear();
  queryClient.clear();
  useSessionStore.setState(initialSessionState, true);
}

/** Signs in through the session service (as a previous app run would have), then "restarts" the app. */
export async function signedInDevice(username: string, password = MOCK_PASSWORD) {
  await freshDevice();
  await signIn(username, password);
  queryClient.clear();
  useSessionStore.setState(initialSessionState, true);
}

/**
 * Starts the real app from the app/ folder, as a cold start.
 * renderRouter switches Jest to fake timers; findBy and waitFor advance them, so tests wait with those.
 */
export function startApp(initialUrl = '/') {
  return renderRouter(APP_DIR, { initialUrl });
}

/** Kills the running app (memory is lost, the device storage stays) and starts it again. */
export async function restartApp(running: { unmount: () => unknown }, initialUrl = '/') {
  await running.unmount();
  queryClient.clear();
  // Memory is lost on restart; the SQLite queue and gate list stay, and so does their key.
  resetQueueMemory();
  resetDatabaseKeyMemory();
  resetGateMemory();
  resetPushMemory();
  useSessionStore.setState(initialSessionState, true);
  return startApp(initialUrl);
}
