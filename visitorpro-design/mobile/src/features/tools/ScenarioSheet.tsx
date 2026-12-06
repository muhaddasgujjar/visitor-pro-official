import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Banner, Button, Checkbox, Input, Sheet, Text } from '@/components/ui';
import type { Playbook, Scenario } from '@/features/playbooks';
import { t } from '@/i18n';
import { can } from '@/lib/permissions';
import { useRole } from '@/store/session';
import { spacing } from '@/theme';

import { equipmentPurposeFor, plateFromDetails, scenarioProblem, visitPurposeFor, type ScenarioProblem } from './rules';

function problemText(p: ScenarioProblem): string {
  if (p.kind === 'name') return t('scenario.err.name');
  if (p.kind === 'fields') return t('scenario.err.fields', { fields: p.labels.join(', ') });
  return t('scenario.err.checks', { count: p.left });
}

/**
 * A scenario from the playbook (PRD section 6): the visitor name, the scenario's own fields and its
 * checklist. Every check must be ticked before the visitor goes on to registration, or, for a vehicle
 * scenario, to a new equipment pass with the driver, plate and purpose filled in.
 */
export function ScenarioSheet({ playbook, scenario, onClose }: { playbook: Playbook; scenario: Scenario | null; onClose: () => void }) {
  return (
    <Sheet visible={!!scenario} onClose={onClose} title={scenario?.name}>
      {scenario ? <ScenarioForm key={scenario.id} playbook={playbook} scenario={scenario} onClose={onClose} /> : null}
    </Sheet>
  );
}

function ScenarioForm({ playbook, scenario, onClose }: { playbook: Playbook; scenario: Scenario; onClose: () => void }) {
  const role = useRole();
  const [name, setName] = useState('');
  const [details, setDetails] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState<boolean[]>(() => scenario.checklist.map(() => false));
  const [tried, setTried] = useState(false);
  const problem = scenarioProblem(scenario, { name, details, checked });
  const done = checked.filter(Boolean).length;
  const action = scenario.equipmentPass ? 'equipment.create' : 'visitor.register';
  const allowed = !!role && can(role, action);

  const go = () => {
    setTried(true);
    if (problem || !allowed) return;
    onClose();
    if (scenario.equipmentPass) {
      router.push({
        pathname: '/equipment/new',
        params: { scenario: scenario.id, driverName: name.trim(), plate: plateFromDetails(details), purpose: equipmentPurposeFor(playbook, scenario) },
      });
      return;
    }
    const answers = Object.fromEntries(Object.entries(details).filter(([, v]) => v.trim()).map(([k, v]) => [k, v.trim()]));
    router.push({
      pathname: '/register',
      params: { name: name.trim(), purpose: visitPurposeFor(playbook, scenario), scenario: scenario.id, details: JSON.stringify(answers) },
    });
  };

  return (
    <View style={styles.body} testID={`scenario-sheet-${scenario.id}`}>
      <Text variant="bodySmall" color="muted">
        {scenario.description}
      </Text>
      <Input label={t('scenario.visitorName')} icon="user" placeholder={t('scenario.visitorPlaceholder')} value={name} onChangeText={setName} autoCapitalize="words" testID="scenario-name" />
      {scenario.fields.map((f, i) => (
        <Input key={f.label} label={f.label} placeholder={f.placeholder} value={details[f.label] ?? ''} onChangeText={(v) => setDetails((d) => ({ ...d, [f.label]: v }))} testID={`scenario-field-${i}`} />
      ))}
      {scenario.checklist.length > 0 ? (
        <View style={styles.checks}>
          <Text variant="label" testID="scenario-checks-count">
            {t('scenario.checks', { done, total: scenario.checklist.length })}
          </Text>
          {scenario.checklist.map((c, i) => (
            <Checkbox key={c} label={c} checked={!!checked[i]} onChange={(v) => setChecked((list) => list.map((x, j) => (j === i ? v : x)))} />
          ))}
        </View>
      ) : null}
      {!allowed ? <Banner tone="warning" text={t('scenario.notAllowed')} testID="scenario-not-allowed" /> : null}
      {tried && problem ? (
        <Text variant="caption" color="danger" testID="scenario-problem">
          {problemText(problem)}
        </Text>
      ) : null}
      <View style={styles.row}>
        <Button label={t('common.cancel')} variant="line" style={styles.flex} onPress={onClose} testID="scenario-cancel" />
        <Button
          label={scenario.equipmentPass ? t('scenario.checkInLoad') : t('scenario.checkIn')}
          style={styles.flex2}
          disabled={!allowed}
          onPress={go}
          testID="scenario-go"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md },
  checks: { gap: spacing.xs },
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  flex2: { flex: 2 },
});
