import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { router, useCanGoBack } from 'expo-router';
import { useForm, useWatch } from 'react-hook-form';

import { friendlyMessage } from '@/api';
import { FormInput } from '@/components/form/FormInput';
import { Banner, Button } from '@/components/ui';
import { t } from '@/i18n';
import { useIsOffline } from '@/lib/network';

import { AuthLayout } from './AuthLayout';
import { GoogleButton, OrDivider } from './AuthButtons';
import { PasswordStrength } from './PasswordStrength';
import { signupSchema, type SignupValues } from './forms';
import { signUp } from './session';
import { useGoogleSignIn } from './useGoogleSignIn';

export function SignupScreen() {
  const canGoBack = useCanGoBack();
  const offline = useIsOffline();
  const { control, handleSubmit } = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: { name: '', username: '', email: '', password: '' },
  });
  const password = useWatch({ control, name: 'password' });
  const signup = useMutation({ mutationFn: (v: SignupValues) => signUp(v) });
  const google = useGoogleSignIn();
  const busy = signup.isPending || google.isPending;
  const submit = () => void handleSubmit((v) => signup.mutate(v))();

  return (
    <AuthLayout
      mode="signup"
      shakeKey={signup.failureCount + google.failureCount}
      testID="signup-screen"
      title={t('signup.title')}
      subtitle={t('signup.subtitle')}
      onBack={canGoBack ? () => router.back() : undefined}
      offlineMessage={t('states.offlineForm')}
      footer={
        <>
          <Button label={t('signup.submit')} loading={signup.isPending} disabled={offline || busy} onPress={submit} testID="signup-submit" />
          <OrDivider label={t('auth.orContinue')} />
          <GoogleButton label={t('google.signUp')} onPress={() => google.mutate()} loading={google.isPending} disabled={offline || busy} testID="signup-google" />
        </>
      }
    >
      {signup.error ? <Banner text={friendlyMessage(signup.error)} testID="signup-error" /> : null}
      {google.error ? <Banner tone="danger" text={friendlyMessage(google.error)} testID="signup-google-error" /> : null}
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
      <PasswordStrength password={password} />
    </AuthLayout>
  );
}

