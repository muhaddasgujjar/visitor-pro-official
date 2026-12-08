import {
  allowScreenCaptureAsync,
  disableAppSwitcherProtectionAsync,
  enableAppSwitcherProtectionAsync,
  preventScreenCaptureAsync,
} from 'expo-screen-capture';
import { useEffect } from 'react';
import { Platform } from 'react-native';

/**
 * Rule 2: on screens that show ID data, block screenshots and screen recording on Android
 * (FLAG_SECURE, which also blanks the app-switcher preview) and blur the iOS app-switcher preview.
 *
 * iOS screenshot blocking is deliberately not used: expo-screen-capture does it by moving the app
 * window inside a hidden secure text field, which takes keyboard focus from the form's own fields
 * (the keyboard closed after every character on the registration form, found on an iPhone 13 Pro).
 * The rule asks for screenshot blocking on Android only.
 */
export function useSecureScreen(key = 'id-data'): void {
  useEffect(() => {
    if (Platform.OS === 'android') {
      preventScreenCaptureAsync(key).catch(() => undefined);
      return () => {
        allowScreenCaptureAsync(key).catch(() => undefined);
      };
    }
    if (Platform.OS === 'ios') {
      enableAppSwitcherProtectionAsync(1).catch(() => undefined);
      return () => {
        disableAppSwitcherProtectionAsync().catch(() => undefined);
      };
    }
    return undefined;
  }, [key]);
}
