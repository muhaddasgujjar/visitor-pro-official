import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { router, useCanGoBack } from 'expo-router';
import { useForm } from 'react-hook-form';

import { api, friendlyMessage } from '@/api';
import { FormInput } from '@/components/form/FormInput';
import { Banner, Button, Screen, Text, useToast } from '@/components/ui';
import { changePasswordSchema, type ChangePasswordValues } from '@/features/auth/forms';
import { t } from '@/i18n';
import { useIsOffline } from '@/lib/network';

export function ChangePasswordScreen() {
  const canGoBack = useCanGoBack();
  const offline = useIsOffline();
  const toast = useToast();
  const { control, handleSubmit } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirm: '' },
  });
  const change = useMutation({
    mutationFn: (v: ChangePasswordValues) => api.auth.changePassword({ currentPassword: v.currentPassword, newPassword: v.newPassword }),
    onSuccess: () => {
      toast.show(t('password.changed'), 'success');
      if (router.canGoBack()) router.back();
    },
  });
  const submit = () => void handleSubmit((v) => change.mutate(v))();

  return (
    <Screen
      title={t('password.title')}
      onBack={canGoBack ? () => router.back() : undefined}
      offlineMessage={t('states.offlineForm')}
      testID="password-screen"
      footer={<Button label={t('password.submit')} loading={change.isPending} disabled={offline || change.isPending} onPress={submit} testID="password-submit" />}
    >
      <Text variant="body" color="muted">
        {t('password.body')}
      </Text>
      {change.error ? <Banner text={friendlyMessage(change.error)} testID="password-error" /> : null}
      <FormInput control={control} name="currentPassword" label={t('password.current')} secureTextEntry autoComplete="current-password" testID="pw-current" />
      <FormInput control={control} name="newPassword" label={t('password.new')} hint={t('signup.passwordHint')} secureTextEntry autoComplete="new-password" testID="pw-new" />
      <FormInput control={control} name="confirm" label={t('password.confirm')} secureTextEntry autoComplete="new-password" testID="pw-confirm" onSubmitEditing={submit} />
    </Screen>
  );
}
