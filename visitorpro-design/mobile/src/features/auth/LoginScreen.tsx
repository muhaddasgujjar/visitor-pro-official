import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { router, useCanGoBack, type Href } from 'expo-router';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Pressable, StyleSheet, View } from 'react-native';

import { friendlyMessage, isApiError, usingMockApi } from '@/api';
import { loadMockServer } from '@/api/mockServer';
import { FormInput } from '@/components/form/FormInput';
import { Banner, Button, Checkbox, Text } from '@/components/ui';
import { t } from '@/i18n';
import { canOpen, setPendingHref, useDeepLinkStore } from '@/lib/deepLink';
import { useIsOffline } from '@/lib/network';
import { useSessionStore } from '@/store/session';
import { spacing } from '@/theme';

import { AuthLayout } from './AuthLayout';
import { GoogleButton, OrDivider } from './AuthButtons';
import { loginSchema, type LoginValues } from './forms';
import { signIn } from './session';
import { useGoogleSignIn } from './useGoogleSignIn';

function loginError(error: unknown): string {
  if (isApiError(error)) {
    if (error.code === 'locked_out') return t('login.lockedOut');
    if (error.code === 'unauthorized') return t('errors.wrongLoginPlain');
    if (error.code === 'member_disabled') return t('login.disabled');
  }
  return friendlyMessage(error);
}

export function LoginScreen() {
  const canGoBack = useCanGoBack();
  const offline = useIsOffline();
  const reason = useSessionStore((s) => s.signOutReason);
  const [keep, setKeep] = useState(true);
  const { control, handleSubmit, getValues, setError, setFocus } = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { username: '', password: '' } });
  const login = useMutation({
    mutationFn: (v: LoginValues) => signIn(v.username, v.password, keep),
    onSuccess: () => {
      // A link opened before signing in (passes, notifications) opens now if the user may see it.
      const { pendingHref } = useDeepLinkStore.getState();
      const { orgId } = useSessionStore.getState();
      if (pendingHref && canOpen(pendingHref, { signedIn: true, hasOrg: orgId !== null })) {
        setPendingHref(null);
        router.replace(pendingHref as Href);
      }
    },
  });
  const google = useGoogleSignIn(keep);
  const submit = () => void handleSubmit((v) => login.mutate(v))();
  const locked = isApiError(login.error) && login.error.code === 'locked_out';

  const busy = login.isPending || google.isPending;
  const notice = login.error || google.error ? null : reason === 'disabled' ? t('login.disabled') : reason === 'expired' ? t('login.expired') : null;

  return (
    <AuthLayout
      mode="login"
      shakeKey={login.failureCount + google.failureCount}
      testID="login-screen"
      title={t('login.title')}
      subtitle={t('login.subtitle')}
      onBack={canGoBack ? () => router.back() : undefined}
      offlineMessage={t('states.offlineForm')}
      footer={
        <>
          <Button label={t('login.submit')} loading={login.isPending} disabled={offline || busy} onPress={submit} testID="login-submit" />
          <OrDivider label={t('auth.orContinue')} />
          <GoogleButton label={t('google.continue')} onPress={() => google.mutate()} loading={google.isPending} disabled={offline || busy} testID="login-google" />
        </>
      }
    >
      {notice ? <Banner tone="warning" text={notice} testID="login-notice" /> : null}
      {login.error ? <Banner tone="danger" icon={locked ? 'lock' : undefined} text={loginError(login.error)} testID="login-error" /> : null}
      {google.error ? <Banner tone="danger" text={friendlyMessage(google.error)} testID="login-google-error" /> : null}
      <FormInput
        control={control}
        name="username"
        label={t('login.username')}
        placeholder={t('login.usernamePlaceholder')}
        icon="user"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
        textContentType="username"
        testID="login-username"
      />
      <FormInput
        control={control}
        name="password"
        label={t('login.password')}
        placeholder={t('login.passwordPlaceholder')}
        icon="lock"
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        testID="login-password"
        onSubmitEditing={submit}
      />
      <View style={styles.between}>
        <Checkbox label={t('login.keepSignedIn')} checked={keep} onChange={setKeep} />
        <Pressable accessibilityRole="link" onPress={() => {
            // The reset needs to know whose password: the username (or email) typed above.
            const typed = getValues('username').trim();
            if (!typed) {
              setError('username', { message: t('login.forgotNeedsUsername') });
              setFocus('username');
              return;
            }
            router.push({ pathname: '/forgot-password', params: { username: typed } });
          }} hitSlop={8} style={styles.link} testID="login-forgot">
          <Text variant="label" color="primaryDark">
            {t('login.forgot')}
          </Text>
        </Pressable>
      </View>
      {usingMockApi ? (
        <Text variant="caption" color="muted">
          {t('login.demoHint', { password: loadMockServer().MOCK_PASSWORD })}
        </Text>
      ) : null}
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  link: { minHeight: 44, justifyContent: 'center' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, flexWrap: 'wrap' },
});
