import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { router, useCanGoBack, useLocalSearchParams } from 'expo-router';
import { useForm } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { api, friendlyMessage, usingMockApi } from '@/api';
import { loadMockServer } from '@/api/mockServer';
import { FormInput } from '@/components/form/FormInput';
import { Banner, Button, Icon, Screen, Text } from '@/components/ui';
import { t } from '@/i18n';
import { useIsOffline } from '@/lib/network';
import { colors, spacing } from '@/theme';

import { forgotBody, forgotSchema, type ForgotValues } from './forms';

function goToLogin(canGoBack: boolean) {
  if (canGoBack) router.back();
  else router.replace('/login');
}

/**
 * Forgot password (FR-02, canvas FORGOT): asks for the username or work email (the username typed on
 * the log-in screen is filled in), then always says "Check your inbox", whether or not an account
 * matches, so the screen cannot be used to find accounts.
 */
export function ForgotPasswordScreen() {
  const canGoBack = useCanGoBack();
  const offline = useIsOffline();
  const { username } = useLocalSearchParams<{ username?: string }>();
  const { control, handleSubmit, getValues } = useForm<ForgotValues>({ resolver: zodResolver(forgotSchema), defaultValues: { login: username?.trim() ?? '' } });
  const send = useMutation({ mutationFn: (v: ForgotValues) => api.auth.forgotPassword(forgotBody(v.login)) });
  const submit = () => void handleSubmit((v) => send.mutate(v))();

  if (send.isSuccess) {
    const mockToken = usingMockApi ? loadMockServer().mockLatestResetToken(getValues('login')) : null;
    return (
      <Screen testID="forgot-sent" footer={<Button label={t('forgot.backToLogin')} onPress={() => goToLogin(canGoBack)} testID="forgot-back-login" />}>
        <View style={styles.sent}>
          <View style={styles.circle}>
            <Icon name="mail" size={34} color="primary" />
          </View>
          <Text variant="display" accessibilityRole="header" style={styles.center}>
            {t('forgot.sentTitle')}
          </Text>
          <Text variant="body" color="muted" style={styles.center}>
            {t('forgot.sentBody')}
          </Text>
          {mockToken ? (
            <Button
              label={t('forgot.mockOpenLink')}
              variant="line"
              size="medium"
              fullWidth={false}
              onPress={() => router.push({ pathname: '/reset-password', params: { token: mockToken } })}
              testID="forgot-mock-open"
            />
          ) : null}
        </View>
      </Screen>
    );
  }

  return (
    <Screen
      testID="forgot-screen"
      onBack={() => goToLogin(canGoBack)}
      offlineMessage={t('states.offlineForm')}
      footer={<Button label={t('forgot.submit')} loading={send.isPending} disabled={offline || send.isPending} onPress={submit} testID="forgot-submit" />}
    >
      <View style={styles.circleSmall}>
        <Icon name="lock" size={26} color="primary" />
      </View>
      <View style={styles.heading}>
        <Text variant="display" accessibilityRole="header">
          {t('forgot.title')}
        </Text>
        <Text variant="body" color="muted">
          {t('forgot.body')}
        </Text>
      </View>
      {send.error ? <Banner tone="danger" text={friendlyMessage(send.error)} testID="forgot-error" /> : null}
      <FormInput
        control={control}
        name="login"
        label={t('forgot.email')}
        placeholder={t('forgot.emailPlaceholder')}
        icon="mail"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
        textContentType="username"
        onSubmitEditing={submit}
        testID="forgot-email"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { gap: spacing.xs },
  sent: { alignItems: 'center', gap: spacing.md, paddingTop: spacing.xxl },
  center: { textAlign: 'center' },
  circle: { width: 84, height: 84, borderRadius: 42, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  circleSmall: { width: 56, height: 56, borderRadius: 18, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
});
