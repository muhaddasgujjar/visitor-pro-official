import { disableAppSwitcherProtectionAsync, enableAppSwitcherProtectionAsync, usePreventScreenCapture } from 'expo-screen-capture';
import { useEffect } from 'react';
import { Platform } from 'react-native';

/**
 * Rule 2: on screens that show ID data, block screenshots and screen recording (Android sets
 * FLAG_SECURE, which also blanks the app-switcher preview) and blur the iOS app-switcher preview.
 */
export function useSecureScreen(key = 'id-data'): void {
  usePreventScreenCapture(key);
  useEffect(() => {
    if (Platform.OS !== 'ios') return undefined;
    enableAppSwitcherProtectionAsync(1).catch(() => undefined);
    return () => {
      disableAppSwitcherProtectionAsync().catch(() => undefined);
    };
  }, []);
}
