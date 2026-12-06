import AsyncStorage from '@react-native-async-storage/async-storage';
import { waitFor } from '@testing-library/react-native';

import { api, ApiError } from '@/api';
import { MOCK_PASSWORD, db, resetDb } from '@/mocks/db';
import { mockDisableMember } from '@/mocks/devtools';
import { storageKeys } from '@/lib/storage';
import { initialSessionState, selectActiveOrg, useSessionStore } from '@/store/session';

import { secureStoreData } from '../../../../test/secureStoreMock';
import { restoreSession, signIn, signOut, switchOrg } from '../session';

const state = () => useSessionStore.getState();

/** Every value ever written to AsyncStorage during the test. */
function asyncStorageWrites(): string[] {
  const setItem = AsyncStorage.setItem as jest.Mock;
  const multiSet = AsyncStorage.multiSet as jest.Mock;
  return [
    ...setItem.mock.calls.map(([k, v]: [string, string]) => `${k}=${v}`),
    ...multiSet.mock.calls.flatMap(([pairs]: [[string, string][]]) => pairs.map(([k, v]) => `${k}=${v}`)),
  ];
}

beforeEach(async () => {
  resetDb();
  secureStoreData.clear();
  await AsyncStorage.clear();
  jest.clearAllMocks();
  useSessionStore.setState(initialSessionState, true);
});

describe('session: secure storage', () => {
  it('keeps access and refresh tokens in secure storage and never in AsyncStorage', async () => {
    await signIn('hamza.ali', MOCK_PASSWORD);
    const { accessToken, refreshToken } = state();
    expect(secureStoreData.get('vp.accessToken')).toBe(accessToken);
    expect(secureStoreData.get('vp.refreshToken')).toBe(refreshToken);

    // Restart and rotate, then switch organization: still nothing token-like in plain storage.
    useSessionStore.setState(initialSessionState, true);
    await restoreSession();
    const writes = asyncStorageWrites().join('\n');
    for (const token of [accessToken, refreshToken, state().accessToken, state().refreshToken]) {
      expect(token).toBeTruthy();
      expect(writes).not.toContain(token as string);
    }
    expect(writes).not.toMatch(/\b(at|rt)_t_/);
  });

  it('stores no tokens on the device when "keep me signed in" is off', async () => {
    await signIn('hamza.ali', MOCK_PASSWORD, false);
    expect(state().status).toBe('signedIn');
    expect(secureStoreData.size).toBe(0);
    useSessionStore.setState(initialSessionState, true);
    await restoreSession();
    expect(state().status).toBe('signedOut');
  });

  it('clears secure storage on sign-out and revokes the refresh token', async () => {
    await signIn('hamza.ali', MOCK_PASSWORD);
    const { refreshToken } = state();
    await signOut();
    // Tokens are gone; only the device key of the encrypted local databases stays (Milestone 8).
    expect([...secureStoreData.keys()]).toEqual(['vp.localDbKey']);
    expect(state().status).toBe('signedOut');
    await waitFor(() => expect(db.current.refreshTokens.has(refreshToken as string)).toBe(false));
  });
});

describe('session: restore on app start', () => {
  it('signs out when nothing is stored', async () => {
    await restoreSession();
    expect(state().status).toBe('signedOut');
    expect(state().signOutReason).toBeNull();
  });

  it('rotates the refresh token and reopens the last active organization', async () => {
    await signIn('sara.qureshi', MOCK_PASSWORD);
    await switchOrg('org_lakeview');
    const oldRefresh = state().refreshToken as string;

    useSessionStore.setState(initialSessionState, true); // app killed
    await restoreSession();

    expect(state().status).toBe('signedIn');
    expect(state().user?.username).toBe('sara.qureshi');
    expect(selectActiveOrg(state())?.name).toBe('Lakeview Hotel');
    expect(selectActiveOrg(state())?.role).toBe('staff');
    // Rotation: a new refresh token is stored and the old one no longer works.
    expect(state().refreshToken).not.toBe(oldRefresh);
    expect(secureStoreData.get('vp.refreshToken')).toBe(state().refreshToken);
    await expect(api.auth.refresh(oldRefresh)).rejects.toMatchObject({ code: 'unauthorized' });
  });

  it('falls back to the first organization when the last one is gone', async () => {
    await signIn('sara.qureshi', MOCK_PASSWORD);
    await AsyncStorage.setItem(storageKeys.lastOrg('u_sara'), JSON.stringify('org_removed'));
    useSessionStore.setState(initialSessionState, true);
    await restoreSession();
    expect(state().orgId).toBe('org_crescent');
  });

  it('opens from the device cache when the network is unreachable', async () => {
    await signIn('imran.shah', MOCK_PASSWORD);
    useSessionStore.setState(initialSessionState, true);
    const refresh = jest.spyOn(api.auth, 'refresh').mockRejectedValueOnce(new ApiError('network', 'offline', 0));
    await restoreSession();
    expect(state().status).toBe('signedIn');
    expect(state().restoredOffline).toBe(true);
    expect(selectActiveOrg(state())?.role).toBe('guard');
    refresh.mockRestore();
  });

  it('signs out a member whose access was turned off, with a clear reason', async () => {
    await signIn('hamza.ali', MOCK_PASSWORD);
    mockDisableMember('u_hamza', 'org_crescent');
    useSessionStore.setState(initialSessionState, true);
    await restoreSession();
    expect(state().status).toBe('signedOut');
    expect(state().signOutReason).toBe('disabled');
    expect(secureStoreData.size).toBe(0);
  });

  it('signs out a signed-in member as soon as a request finds their access turned off', async () => {
    await signIn('hamza.ali', MOCK_PASSWORD);
    mockDisableMember('u_hamza', 'org_crescent');
    await expect(api.visits.list()).rejects.toBeTruthy();
    await new Promise((r) => setTimeout(r, 0));
    expect(state().status).toBe('signedOut');
    expect(state().signOutReason).toBe('disabled');
  });
});
