import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { router, useCanGoBack, type Href } from 'expo-router';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Pressable, StyleSheet, View } from 'react-native';

import { friendlyMessage, isApiError, usingMockApi } from '@/api';
import { loadMockServer } from '@/api/mockServer';
import { FormInput } from '@/components/form/FormInput';
import { Banner, Button, Checkbox, Screen, Text } from '@/components/ui';
import { t } from '@/i18n';
import { canOpen, setPendingHref, useDeepLinkStore } from '@/lib/deepLink';
import { useIsOffline } from '@/lib/network';
import { useSessionStore } from '@/store/session';
import { spacing } from '@/theme';

import { BrandMark } from './AuthHeader';
import { loginSchema, type LoginValues } from './forms';
import { signIn } from './session';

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
  const { control, handleSubmit } = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { username: '', password: '' } });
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
  const submit = () => void handleSubmit((v) => login.mutate(v))();
  const locked = isApiError(login.error) && login.error.code === 'locked_out';

  const notice = login.error ? null : reason === 'disabled' ? t('login.disabled') : reason === 'expired' ? t('login.expired') : null;

  return (
    <Screen
      testID="login-screen"
      onBack={canGoBack ? () => router.back() : undefined}
      offlineMessage={t('states.offlineForm')}
      footer={
        <>
          <Button
            label={t('login.submit')}
            loading={login.isPending}
            disabled={offline || login.isPending}
            onPress={submit}
            testID="login-submit"
          />
          <View style={styles.row}>
            <Text variant="bodySmall" color="muted">
              {t('login.noAccount')}
            </Text>
            <Button label={t('login.register')} variant="line" size="medium" fullWidth={false} onPress={() => router.replace('/signup')} />
          </View>
        </>
      }
    >
      <BrandMark size={44} />
      <View style={styles.heading}>
        <Text variant="display" accessibilityRole="header">
          {t('login.title')}
        </Text>
        <Text variant="body" color="muted">
          {t('login.subtitle')}
        </Text>
      </View>
      {notice ? <Banner tone="warning" text={notice} testID="login-notice" /> : null}
      {login.error ? <Banner tone="danger" icon={locked ? 'lock' : undefined} text={loginError(login.error)} testID="login-error" /> : null}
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
        <Pressable accessibilityRole="link" onPress={() => router.push('/forgot-password')} hitSlop={8} style={styles.link} testID="login-forgot">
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  link: { minHeight: 44, justifyContent: 'center' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, flexWrap: 'wrap' },
});
