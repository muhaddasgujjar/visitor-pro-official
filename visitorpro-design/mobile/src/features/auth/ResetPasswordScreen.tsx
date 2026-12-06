import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useForm } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { api, friendlyMessage, isApiError } from '@/api';
import { FormInput } from '@/components/form/FormInput';
import { Banner, Button, Screen, Text, useToast } from '@/components/ui';
import { t } from '@/i18n';
import { useIsOffline } from '@/lib/network';
import { spacing } from '@/theme';

import { resetSchema, type ResetValues } from './forms';

/**
 * Opened from the emailed link (visitorpro://reset-password?token=…). Sets a new password; the server
 * ends every session of the account, so the user logs in again with it.
 */
export function ResetPasswordScreen() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const offline = useIsOffline();
  const toast = useToast();
  const { control, handleSubmit } = useForm<ResetValues>({ resolver: zodResolver(resetSchema), defaultValues: { newPassword: '', confirm: '' } });
  const reset = useMutation({
    mutationFn: (v: ResetValues) => api.auth.resetPassword({ token: token ?? '', newPassword: v.newPassword }),
    onSuccess: () => {
      toast.show(t('reset.done'), 'success');
      router.replace('/login');
    },
  });
  const submit = () => void handleSubmit((v) => reset.mutate(v))();
  const linkBad = !token || (isApiError(reset.error) && reset.error.code === 'invalid_reset_link');

  if (linkBad) {
    return (
      <Screen
        testID="reset-invalid"
        onBack={() => router.replace('/login')}
        footer={<Button label={t('reset.newLink')} onPress={() => router.replace('/forgot-password')} testID="reset-new-link" />}
      >
        <Text variant="display" accessibilityRole="header">
          {t('reset.title')}
        </Text>
        <Banner tone="danger" text={t('errors.invalidResetLink')} testID="reset-error" />
      </Screen>
    );
  }

  return (
    <Screen
      testID="reset-screen"
      onBack={() => router.replace('/login')}
      offlineMessage={t('states.offlineForm')}
      footer={<Button label={t('reset.submit')} loading={reset.isPending} disabled={offline || reset.isPending} onPress={submit} testID="reset-submit" />}
    >
      <View style={styles.heading}>
        <Text variant="display" accessibilityRole="header">
          {t('reset.title')}
        </Text>
        <Text variant="body" color="muted">
          {t('reset.body')}
        </Text>
      </View>
      {reset.error ? <Banner tone="danger" text={friendlyMessage(reset.error)} testID="reset-error" /> : null}
      <FormInput control={control} name="newPassword" label={t('password.new')} hint={t('signup.passwordHint')} secureTextEntry autoComplete="new-password" textContentType="newPassword" testID="reset-new" />
      <FormInput control={control} name="confirm" label={t('password.confirm')} secureTextEntry autoComplete="new-password" textContentType="newPassword" onSubmitEditing={submit} testID="reset-confirm" />
    </Screen>
  );
}

const styles = StyleSheet.create({ heading: { gap: spacing.xs } });
