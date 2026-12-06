import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { router, useCanGoBack } from 'expo-router';
import { useForm } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { friendlyMessage } from '@/api';
import { FormInput } from '@/components/form/FormInput';
import { Banner, Button, Screen, Text } from '@/components/ui';
import { t } from '@/i18n';
import { useIsOffline } from '@/lib/network';
import { spacing } from '@/theme';

import { signupSchema, type SignupValues } from './forms';
import { signUp } from './session';

export function SignupScreen() {
  const canGoBack = useCanGoBack();
  const offline = useIsOffline();
  const { control, handleSubmit } = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: { name: '', username: '', email: '', password: '' },
  });
  const signup = useMutation({ mutationFn: (v: SignupValues) => signUp(v) });
  const submit = () => void handleSubmit((v) => signup.mutate(v))();

  return (
    <Screen
      testID="signup-screen"
      onBack={canGoBack ? () => router.back() : undefined}
      offlineMessage={t('states.offlineForm')}
      footer={
        <>
          <Button label={t('signup.submit')} loading={signup.isPending} disabled={offline || signup.isPending} onPress={submit} testID="signup-submit" />
          <View style={styles.row}>
            <Text variant="bodySmall" color="muted">
              {t('signup.haveAccount')}
            </Text>
            <Button label={t('welcome.login')} variant="line" size="medium" fullWidth={false} onPress={() => router.replace('/login')} />
          </View>
        </>
      }
    >
      <View style={styles.heading}>
        <Text variant="display" accessibilityRole="header">
          {t('signup.title')}
        </Text>
        <Text variant="body" color="muted">
          {t('signup.subtitle')}
        </Text>
      </View>
      {signup.error ? <Banner text={friendlyMessage(signup.error)} testID="signup-error" /> : null}
      <FormInput control={control} name="name" label={t('signup.name')} placeholder={t('signup.namePlaceholder')} autoComplete="name" testID="signup-name" />
      <FormInput
        control={control}
        name="username"
        label={t('signup.username')}
        hint={t('signup.usernameHint')}
        placeholder={t('signup.usernamePlaceholder')}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username-new"
        testID="signup-username"
      />
      <FormInput
        control={control}
        name="email"
        label={t('signup.email')}
        placeholder={t('signup.emailPlaceholder')}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        testID="signup-email"
      />
      <FormInput
        control={control}
        name="password"
        label={t('signup.password')}
        hint={t('signup.passwordHint')}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        testID="signup-password"
        onSubmitEditing={submit}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
});
