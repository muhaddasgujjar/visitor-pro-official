import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Button, Icon, Screen, Text, type IconName } from '@/components/ui';
import { t, type TranslationKey } from '@/i18n';
import { colors, radius, spacing } from '@/theme';

import { BrandMark } from './AuthHeader';

const points: { icon: IconName; label: TranslationKey }[] = [
  { icon: 'lock', label: 'welcome.point1' },
  { icon: 'wifiOff', label: 'welcome.point2' },
  { icon: 'clock', label: 'welcome.point3' },
];

export function WelcomeScreen() {
  return (
    <Screen
      testID="welcome-screen"
      footer={
        <>
          <Button label={t('welcome.getStarted')} onPress={() => router.push('/signup')} />
          <View style={styles.row}>
            <Text variant="bodySmall" color="muted">
              {t('welcome.haveAccount')}
            </Text>
            <Button label={t('welcome.login')} variant="line" size="medium" fullWidth={false} onPress={() => router.push('/login')} />
          </View>
        </>
      }
    >
      <View style={styles.hero}>
        <BrandMark />
        <Text variant="display">{t('welcome.title')}</Text>
        <Text variant="body" color="muted">
          {t('welcome.body')}
        </Text>
      </View>
      <View style={styles.points}>
        {points.map((p) => (
          <View key={p.label} style={styles.point}>
            <View style={styles.pointIcon}>
              <Icon name={p.icon} size={20} color="primaryDark" />
            </View>
            <Text variant="bodyStrong">{t(p.label)}</Text>
          </View>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { gap: spacing.lg, marginTop: spacing.xxl },
  points: { gap: spacing.md },
  point: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderRadius: radius.input, borderWidth: 1, borderColor: colors.border, padding: spacing.md },
  pointIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
});
