import Constants, { ExecutionEnvironment } from 'expo-constants';

import { usingMockApi } from '@/api';

/**
 * Google's sign-in sheet on the phone, giving the ID token the API checks (POST /auth/google).
 *
 * @react-native-google-signin/google-signin is native code: it is in development and store builds,
 * never in Expo Go, so it is loaded only when it can be there. Client IDs come from the build:
 * EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID (the token's audience, also in the server's GOOGLE_CLIENT_IDS) and
 * EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID. With the mock API there is no Google: a demo token stands in.
 */
export type GoogleResult =
  | { ok: true; idToken: string }
  | { ok: false; reason: 'cancelled' | 'expo_go' | 'not_configured' | 'play_services' | 'failed' };

const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;

/** The mock server's stand-in for a Google account (src/mocks/handlers.ts). */
export const MOCK_GOOGLE_TOKEN = 'mock-google:demo.google@gmail.com';

type GoogleModule = typeof import('@react-native-google-signin/google-signin');
let configured = false;

function load(): GoogleModule {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require('@react-native-google-signin/google-signin') as GoogleModule;
  if (!configured) {
    mod.GoogleSignin.configure({ webClientId, iosClientId });
    configured = true;
  }
  return mod;
}

export async function googleIdToken(): Promise<GoogleResult> {
  if (usingMockApi) return { ok: true, idToken: MOCK_GOOGLE_TOKEN };
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return { ok: false, reason: 'expo_go' };
  if (!webClientId) return { ok: false, reason: 'not_configured' };
  let mod: GoogleModule;
  try {
    mod = load();
  } catch {
    return { ok: false, reason: 'not_configured' };
  }
  try {
    await mod.GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    // A fresh choice of account each time, so "Continue with Google" can pick another one.
    await mod.GoogleSignin.signOut().catch(() => undefined);
    const res = await mod.GoogleSignin.signIn();
    if (!mod.isSuccessResponse(res)) return { ok: false, reason: 'cancelled' };
    const idToken = res.data.idToken;
    return idToken ? { ok: true, idToken } : { ok: false, reason: 'failed' };
  } catch (e) {
    if (mod.isErrorWithCode(e)) {
      if (e.code === mod.statusCodes.PLAY_SERVICES_NOT_AVAILABLE) return { ok: false, reason: 'play_services' };
      if (e.code === mod.statusCodes.IN_PROGRESS) return { ok: false, reason: 'cancelled' };
    }
    return { ok: false, reason: 'failed' };
  }
}
