import { useMutation } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { createApiClient, friendlyMessage, newIdempotencyKey, usingMockApi } from '@/api';
import { Avatar, BottomTabs, Button, Card, Chip, Icon, Input, Sheet, Text, Toggle, useToast } from '@/components/ui';
import { TABS_BY_ROLE } from '@/features/navigation/tabs';
import { PLAYBOOKS, orgTypes, type OrgType } from '@/features/playbooks';
import { t, type TranslationKey } from '@/i18n';
import { actions, grantFor, roles, type Role } from '@/lib/permissions';
import { formatCnicInput, isValidCnic, maskIdNumber } from '@/lib/validation';
import { MOCK_PASSWORD } from '@/mocks/db';
import { MOCK_API_BASE } from '@/mocks/handlers';
import { createMockFetch } from '@/mocks/mockFetch';
import { colors, orgTypeColors, radius, spacing, typography, type TypographyVariant } from '@/theme';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="headline" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

const swatches = ['primary', 'primaryDark', 'primarySoft', 'ink', 'muted', 'bg', 'border', 'success', 'successSoft', 'danger', 'dangerSoft', 'warning', 'warningSoft', 'purpleSoft'] as const;

const filterChips: { key: string; label: TranslationKey; count: number }[] = [
  { key: 'all', label: 'filters.all', count: 5 },
  { key: 'in', label: 'filters.onSite', count: 3 },
  { key: 'expected', label: 'filters.expected', count: 1 },
  { key: 'out', label: 'filters.left', count: 1 },
];

const demoUsers:Record<Role, { username: string; name: string }> = {
  admin: { username: 'sara.qureshi', name: 'Sara Qureshi' },
  staff: { username: 'hamza.ali', name: 'Hamza Ali' },
  guard: { username: 'imran.shah', name: 'Imran Shah' },
};

function MockApiDemo({ role }: { role: Role }) {
  const demo = useMutation({
    mutationFn: async () => {
      // A throwaway client with its own token, so the demo never touches the signed-in session.
      let token: string | null = null;
      let orgId: string | null = null;
      const demoApi = createApiClient({
        baseUrl: MOCK_API_BASE,
        fetch: createMockFetch(),
        getAccessToken: () => token,
        getOrgId: () => orgId,
        newIdempotencyKey,
      });
      token = (await demoApi.auth.login({ username: demoUsers[role].username, password: MOCK_PASSWORD })).tokens.accessToken;
      const orgs = await demoApi.orgs.mine();
      const org = orgs.find((o) => o.id === 'org_crescent') ?? orgs[0];
      if (!org) throw new Error('No organization');
      orgId = org.id;
      const [all, onSite] = await Promise.all([demoApi.visits.list(), demoApi.visits.list({ status: 'on_site' })]);
      return { total: all.items.length, onSite: onSite.items.length, org: org.name };
    },
  });

  return (
    <Card>
      <View style={styles.gapMd}>
        <Text variant="caption" color="muted">
          {usingMockApi ? t('gallery.apiIdle') : t('gallery.apiConfigured')}
        </Text>
        <Button
          variant="soft"
          size="medium"
          label={t('gallery.apiLogin', { name: demoUsers[role].name })}
          loading={demo.isPending}
          onPress={() => demo.mutate()}
        />
        {demo.isError ? (
          <Text variant="label" color="danger">
            {friendlyMessage(demo.error)}
          </Text>
        ) : null}
        {demo.data ? (
          <Text variant="bodyStrong" color="success">
            {demo.data.org} · {t('gallery.apiResult', { count: demo.data.total, onSite: demo.data.onSite })}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

export function GalleryScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [name, setName] = useState('');
  const [cnic, setCnic] = useState('');
  const [chip, setChip] = useState('all');
  const [idScan, setIdScan] = useState(true);
  const [photo, setPhoto] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [role, setRole] = useState<Role>('staff');
  const [activeTab, setActiveTab] = useState('home');
  const [orgType, setOrgType] = useState<OrgType>('office');

  const cnicError = cnic.length > 0 && cnic.length >= 15 && !isValidCnic(cnic) ? t('validation.cnic') : undefined;
  const playbook = PLAYBOOKS[orgType];

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + 48 }]}>
        <View>
          <Text variant="display" accessibilityRole="header">
            {t('gallery.title')}
          </Text>
          <Text variant="caption" color="muted">
            {t('gallery.subtitle')}
          </Text>
        </View>

        <Section title={t('gallery.colors')}>
          <View style={styles.wrap}>
            {swatches.map((c) => (
              <View key={c} style={styles.swatchItem}>
                <View style={[styles.swatch, { backgroundColor: colors[c] }]} />
                <Text variant="micro" weight="semibold" color="muted" numberOfLines={1}>
                  {c}
                </Text>
              </View>
            ))}
          </View>
          <View style={styles.wrap}>
            {orgTypes.map((k) => (
              <View key={k} style={[styles.orgDot, { backgroundColor: orgTypeColors[k] }]} accessibilityLabel={k} />
            ))}
          </View>
        </Section>

        <Section title={t('gallery.type')}>
          {(Object.keys(typography) as TypographyVariant[]).map((v) => (
            <Text key={v} variant={v}>
              {v} · {typography[v].fontSize}
            </Text>
          ))}
        </Section>

        <Section title={t('gallery.buttons')}>
          <Button label={t('gallery.primary')} icon="check" onPress={() => toast.show(t('gallery.toastSuccessText'))} />
          <Button label={t('gallery.soft')} variant="soft" />
          <View style={styles.row}>
            <Button label={t('gallery.line')} variant="line" size="medium" style={styles.flex} />
            <Button label={t('gallery.danger')} variant="danger" size="medium" icon="logout" style={styles.flex} />
          </View>
          <View style={styles.row}>
            <Button label={t('gallery.disabled')} disabled size="medium" style={styles.flex} />
            <Button label={t('gallery.loading')} loading size="medium" style={styles.flex} />
          </View>
        </Section>

        <Section title={t('gallery.cards')}>
          <Card tone="primary" onPress={() => undefined} accessibilityLabel={t('gallery.cardTitle')}>
            <View style={styles.row}>
              <Avatar name="Office" color={orgTypeColors.office} size={44} square />
              <View style={styles.flex}>
                <Text variant="bodyStrong">{t('gallery.cardTitle')}</Text>
                <Text variant="caption" color="muted">
                  {t('gallery.cardSub')}
                </Text>
              </View>
              <Icon name="chevronRight" size={20} color="muted" />
            </View>
          </Card>
          <Card tone="warning">
            <Text variant="bodyStrong">{t('gallery.requestsTitle')}</Text>
            <Text variant="caption" color="muted">
              {t('gallery.requestsSub')}
            </Text>
          </Card>
          <View style={styles.row}>
            <Card style={styles.flex}>
              <Text variant="caption" color="muted">
                {t('gallery.staffOnDuty')}
              </Text>
              <Text variant="display">5 / 6</Text>
            </Card>
            <Card style={styles.flex}>
              <Text variant="caption" color="muted">
                {t('gallery.openAlerts')}
              </Text>
              <Text variant="display" color="danger">
                2
              </Text>
            </Card>
          </View>
        </Section>

        <Section title={t('gallery.inputs')}>
          <Input label={t('gallery.nameLabel')} placeholder={t('gallery.namePlaceholder')} value={name} onChangeText={setName} />
          <Input icon="search" placeholder={t('gallery.searchPlaceholder')} />
          <Input
            label={t('gallery.cnicLabel')}
            icon="idCard"
            placeholder="12345-1234567-1"
            keyboardType="number-pad"
            value={cnic}
            onChangeText={(v) => setCnic(formatCnicInput(v))}
            error={cnicError}
            hint={isValidCnic(cnic) ? `${t('gallery.cnicHint')}: ${maskIdNumber(cnic)}` : t('gallery.cnicHint')}
          />
        </Section>

        <Section title={t('gallery.chips')}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
            {filterChips.map(({ key, label, count }) => (
              <Chip key={key} label={t(label)} count={count} selected={chip === key} onPress={() => setChip(key)} />
            ))}
          </ScrollView>
          <View style={styles.wrap}>
            <Chip shape="pill" label={t('gallery.watchBanned')} selected />
            <Chip shape="pill" label={t('gallery.watchFailedId')} />
          </View>
        </Section>

        <Section title={t('gallery.toggles')}>
          <Card padded={false} style={styles.togglesCard}>
            <Toggle label={t('gallery.toggleId')} description={t('gallery.toggleIdSub')} value={idScan} onValueChange={setIdScan} />
            <View style={styles.divider} />
            <Toggle label={t('gallery.togglePhoto')} description={t('gallery.togglePhotoSub')} value={photo} onValueChange={setPhoto} />
          </Card>
        </Section>

        <Section title={t('gallery.avatars')}>
          <View style={styles.row}>
            {['Rina Sari', 'Bilal Ahmed', 'Sana Malik', 'Usman Tariq', 'Hira Farooq'].map((n) => (
              <Avatar key={n} name={n} size={48} />
            ))}
          </View>
          <View style={styles.row}>
            <Avatar name="Rina Sari" size={92} />
            <Avatar name="Crescent Tech" size={36} color={colors.primary} square />
          </View>
        </Section>

        <Section title={t('gallery.sheet')}>
          <Button label={t('gallery.openSheet')} variant="line" onPress={() => setSheetOpen(true)} />
        </Section>

        <Section title={t('gallery.toasts')}>
          <View style={styles.row}>
            <Button size="medium" variant="soft" style={styles.flex} label={t('gallery.toastSuccess')} onPress={() => toast.show(t('gallery.toastSuccessText'), 'success')} />
            <Button size="medium" variant="soft" style={styles.flex} label={t('gallery.toastWarning')} onPress={() => toast.show(t('gallery.toastWarningText'), 'warning')} />
          </View>
        </Section>

        <Section title={t('gallery.tabs')}>
          <View style={styles.wrap}>
            {roles.map((r) => (
              <Chip key={r} shape="pill" label={t(`roles.${r}`)} selected={role === r} onPress={() => setRole(r)} />
            ))}
          </View>
          <View style={styles.tabsFrame}>
            <BottomTabs
              inline
              config={TABS_BY_ROLE[role]}
              activeKey={activeTab}
              onTabPress={(k) => setActiveTab(k)}
              onCenterPress={(k) => toast.show(t('gallery.centerPressed', { name: k }))}
            />
          </View>
        </Section>

        <Section title={t('gallery.permissions')}>
          <Card padded={false}>
            <View style={[styles.permRow, styles.permHead]}>
              <Text variant="micro" color="muted" style={styles.permAction}>
                {t('gallery.role')}
              </Text>
              {roles.map((r) => (
                <Text key={r} variant="micro" color="muted" style={styles.permCell}>
                  {t(`roles.${r}`)}
                </Text>
              ))}
            </View>
            {actions.map((a) => (
              <View key={a} style={styles.permRow}>
                <Text variant="micro" weight="semibold" style={styles.permAction}>
                  {a}
                </Text>
                {roles.map((r) => {
                  const g = grantFor(r, a);
                  return (
                    <Text key={r} variant="micro" color={g === 'full' ? 'success' : g === 'own' ? 'warning' : 'mutedLight'} style={styles.permCell}>
                      {t(`grant.${g}`)}
                    </Text>
                  );
                })}
              </View>
            ))}
          </Card>
        </Section>

        <Section title={t('gallery.playbooks')}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
            {orgTypes.map((k) => (
              <Chip key={k} shape="pill" label={PLAYBOOKS[k].label} selected={orgType === k} onPress={() => setOrgType(k)} />
            ))}
          </ScrollView>
          <Card>
            <View style={styles.row}>
              <Avatar name={playbook.label} color={playbook.color} size={44} square />
              <View style={styles.flex}>
                <Text variant="bodyStrong">{playbook.label}</Text>
                <Text variant="caption" color="muted">
                  {t('gallery.scenarios', { count: playbook.scenarios.length })}
                </Text>
              </View>
            </View>
            <Text variant="bodySmall" color="inkSoft" style={styles.mtSm}>
              {playbook.tagline}
            </Text>
            <Text variant="label" style={styles.mtMd}>
              {t('gallery.rules')}
            </Text>
            {playbook.rules.map((r) => (
              <Text key={r.label} variant="caption" color="inkSoft">
                {r.label}: {r.value}
              </Text>
            ))}
            {playbook.scenarios.map((s) => (
              <View key={s.id} style={styles.scenario}>
                <Text variant="bodyStrong">
                  {s.name}
                  {s.equipmentPass ? ` · ${t('gallery.equipmentTag')}` : ''}
                </Text>
                <Text variant="caption" color="muted">
                  {s.description}
                </Text>
                <Text variant="micro" weight="medium" color="mutedLight">
                  {s.fields.map((f) => f.label).join(' · ')} · {t('gallery.checks', { count: s.checklist.length })}
                </Text>
              </View>
            ))}
          </Card>
        </Section>

        <Section title={t('gallery.api')}>
          <MockApiDemo role={role} />
        </Section>
      </ScrollView>

      <Sheet visible={sheetOpen} onClose={() => setSheetOpen(false)} title={t('gallery.sheetTitle')}>
        <View style={styles.sheetIcon}>
          <Icon name="logout" size={30} color="danger" />
        </View>
        <Text variant="bodySmall" color="muted" align="center">
          {t('gallery.sheetBody')}
        </Text>
        <View style={styles.row}>
          <Button label={t('common.cancel')} variant="line" style={styles.flex} onPress={() => setSheetOpen(false)} />
          <Button
            label={t('gallery.danger')}
            variant="danger"
            style={styles.flex}
            onPress={() => {
              setSheetOpen(false);
              toast.show(t('gallery.toastSuccessText'));
            }}
          />
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: spacing.screen, gap: spacing.xxxl },
  section: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  flex: { flex: 1 },
  gapMd: { gap: spacing.md },
  mtSm: { marginTop: spacing.sm },
  mtMd: { marginTop: spacing.md, marginBottom: spacing.xxs },
  swatchItem: { width: 72, gap: 4 },
  swatch: { height: 44, borderRadius: radius.chipRect, borderWidth: 1, borderColor: colors.border },
  orgDot: { width: 28, height: 28, borderRadius: 14 },
  togglesCard: { paddingLeft: spacing.xl, paddingRight: spacing.md, paddingVertical: spacing.xs },
  divider: { height: 1, backgroundColor: colors.border },
  tabsFrame: { borderRadius: radius.card, overflow: 'visible', paddingTop: 26, backgroundColor: colors.surfaceTint },
  permRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  permHead: { borderTopWidth: 0 },
  permAction: { flex: 1.6 },
  permCell: { flex: 1, textAlign: 'center' },
  scenario: { marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, gap: 2 },
  sheetIcon: { alignSelf: 'center', width: 64, height: 64, borderRadius: 32, backgroundColor: colors.dangerSoft, alignItems: 'center', justifyContent: 'center' },
});
