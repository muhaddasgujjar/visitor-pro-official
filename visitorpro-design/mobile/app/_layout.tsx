import '@/lib/polyfills';

// Per-weight imports so only the four token weights (500, 600, 700, 800) are bundled.
import { PlusJakartaSans_500Medium } from '@expo-google-fonts/plus-jakarta-sans/500Medium';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans/800ExtraBold';
import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack, useUnstableGlobalHref } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '@/components/ui';
import { PushManager } from '@/features/alerts/PushManager';
import { BrandedSplash } from '@/features/auth/BrandedSplash';
import { restoreSession } from '@/features/auth/session';
import { EmergencyFrame } from '@/features/emergency/EmergencyBanner';
import { CrashScreen } from '@/features/navigation/CrashScreen';
import { initCrashReporting, setCrashContext } from '@/lib/crashReporting';
import { canOpen, isDeepLink, setPendingHref, useDeepLinkStore } from '@/lib/deepLink';
import { queryClient } from '@/lib/queryClient';
import { SyncManager } from '@/offline/SyncManager';
import { useRole, useSessionStore } from '@/store/session';
import { colors } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => undefined);
initCrashReporting();

/** A screen that throws while rendering: report it and offer to try again (Milestone 8). */
export { CrashScreen as ErrorBoundary };

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });
  const status = useSessionStore((s) => s.status);
  const hasOrg = useSessionStore((s) => s.orgId !== null);
  const userId = useSessionStore((s) => s.user?.id ?? null);
  const orgId = useSessionStore((s) => s.orgId);
  const role = useRole();
  // Crash reports carry ids only: who (opaque id), which organization, which role.
  useEffect(() => setCrashContext(userId, orgId, role), [userId, orgId, role]);

  // A link opened while the session restores is replayed by the index route afterwards.
  const href = useUnstableGlobalHref();
  const pending = useDeepLinkStore((st) => st.pendingHref);
  useEffect(() => {
    if (status === 'restoring' && isDeepLink(href)) setPendingHref(href);
    // Reached it (the navigator may restore the linked screen itself): nothing left to replay.
    else if (status !== 'restoring' && pending === href && canOpen(href, { signedIn: status === 'signedIn', hasOrg })) setPendingHref(null);
  }, [status, href, pending, hasOrg]);

  // Restore the session from secure storage once, on app start.
  useEffect(() => {
    restoreSession().catch(() => undefined);
  }, []);

  const ready = fontsLoaded || !!fontError;
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);

  if (!ready) return null;

  const signedIn = status === 'signedIn';
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <StatusBar style={status === 'restoring' ? 'light' : 'dark'} />
          <SyncManager />
          <PushManager />
          {status === 'restoring' ? (
            <BrandedSplash />
          ) : (
            <EmergencyFrame>
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
              <Stack.Screen name="index" />
              <Stack.Protected guard={!signedIn}>
                <Stack.Screen name="(auth)" />
              </Stack.Protected>
              <Stack.Protected guard={signedIn}>
                <Stack.Screen name="onboarding" />
                <Stack.Screen name="org-new" />
                <Stack.Screen name="join" />
                <Stack.Screen name="change-password" />
              </Stack.Protected>
              <Stack.Protected guard={signedIn && hasOrg}>
                <Stack.Screen name="(app)" />
                <Stack.Screen name="visit/[id]" />
                <Stack.Screen name="register" />
                <Stack.Screen name="prebook" />
                <Stack.Screen name="pass/[id]" />
                <Stack.Screen name="scan" options={{ contentStyle: { backgroundColor: colors.ink } }} />
                <Stack.Screen name="requests" />
                <Stack.Screen name="watchlist" />
                <Stack.Screen name="emergency" />
                <Stack.Screen name="equipment" />
                <Stack.Screen name="equipment/new" />
                <Stack.Screen name="equipment/[id]" />
                <Stack.Screen name="equipment/return/[id]" />
                <Stack.Screen name="tools" />
                <Stack.Screen name="organization" />
                <Stack.Screen name="audit" />
                <Stack.Screen name="settings" />
              </Stack.Protected>
              <Stack.Screen name="gallery" />
            </Stack>
            </EmergencyFrame>
          )}
        </ToastProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
