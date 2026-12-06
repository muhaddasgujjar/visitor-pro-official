import { Redirect } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { friendlyMessage } from '@/api/errors';
import type { Report, ReportRange } from '@/api/schema';
import { Button, Card, QueryView, Screen, Text, useToast } from '@/components/ui';
import { t } from '@/i18n';
import { useIsOffline } from '@/lib/network';
import { can } from '@/lib/permissions';
import { useRole } from '@/store/session';
import { colors, compactFontScale, radius, spacing } from '@/theme';

import { useExportReport, useReport } from './queries';
import { barsOf, RANGES, tilesOf } from './rules';

/** Reports (admin, FR-21): daily, weekly and monthly totals with the change, the traffic chart, PDF export. */
export function ReportsScreen() {
  const role = useRole();
  const allowed = !!role && can(role, 'reports.view');
  const [range, setRange] = useState<ReportRange>('daily');
  const report = useReport(range, allowed);
  const exportPdf = useExportReport();
  const toast = useToast();
  const offline = useIsOffline();

  if (role && !allowed) return <Redirect href="/home" />;

  const download = () =>
    exportPdf.mutate(range, {
      onSuccess: async ({ url }) => {
        try {
          await Linking.openURL(url);
          toast.show(t('reports.exported'), 'success');
        } catch {
          toast.show(t('reports.exportFailed'), 'warning');
        }
      },
      onError: (e) => toast.show(friendlyMessage(e), 'warning'),
    });

  return (
    <Screen tabBarInset testID="reports-screen">
      <Text variant="display" accessibilityRole="header">
        {t('reports.title')}
      </Text>
      <View style={styles.segment} accessibilityRole="tablist">
        {RANGES.map((r) => (
          <Pressable key={r} accessibilityRole="tab" accessibilityState={{ selected: r === range }} accessibilityLabel={t(`reports.range.${r}`)} onPress={() => setRange(r)} style={[styles.segmentItem, r === range && styles.segmentOn]} testID={`reports-range-${r}`}>
            <Text variant="bodyStrong" color={r === range ? 'primaryDark' : 'inkSoft'}>
              {t(`reports.range.${r}`)}
            </Text>
          </Pressable>
        ))}
      </View>
      <QueryView query={report}>{(r) => <ReportBody report={r} />}</QueryView>
      <Button label={t('reports.export')} icon="download" onPress={download} loading={exportPdf.isPending} disabled={offline || !report.data} testID="reports-export" />
    </Screen>
  );
}

function ReportBody({ report }: { report: Report }) {
  const bars = barsOf(report.traffic);
  const peak = bars.find((b) => b.peak);
  return (
    <>
      <View style={styles.tiles}>
        {tilesOf(report).map((tile) => (
          <View key={tile.key} style={styles.tile} testID={`reports-tile-${tile.key}`}>
            <Text variant="caption" color="muted">
              {t(tile.label)}
            </Text>
            <Text variant="display">{tile.value}</Text>
            {tile.delta ? (
              <Text variant="micro" color={tile.delta.tone === 'up' ? 'success' : tile.delta.tone === 'down' ? 'danger' : 'muted'} testID={`reports-delta-${tile.key}`}>
                {t(`reports.vs.${report.range}`, { delta: tile.delta.text })}
              </Text>
            ) : null}
          </View>
        ))}
      </View>
      <Card testID="reports-traffic">
        <Text variant="headline">{t('reports.traffic')}</Text>
        <View
          style={styles.chart}
          accessible
          accessibilityLabel={peak ? t('reports.trafficLabel', { label: peak.label, count: peak.count }) : t('reports.noTraffic')}
          testID="reports-chart"
        >
          {bars.map((b) => (
            <View key={b.label} style={styles.barCol}>
              <View style={styles.barTrack}>
                <View style={[styles.bar, { height: `${Math.max(b.height * 100, b.count ? 6 : 2)}%`, backgroundColor: b.peak ? colors.primary : '#C9D9FF' }]} />
              </View>
              <Text variant="micro" color="muted" numberOfLines={1} maxFontSizeMultiplier={compactFontScale}>
                {b.label}
              </Text>
            </View>
          ))}
        </View>
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  segment: { flexDirection: 'row', backgroundColor: colors.surfaceTint, borderRadius: radius.cardLarge, padding: 4, gap: 4 },
  segmentItem: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.cardLarge - 4 },
  segmentOn: { backgroundColor: colors.surface },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { flexBasis: '48%', flexGrow: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.cardLarge, padding: spacing.lg, gap: 2 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xs, height: 170, marginTop: spacing.md },
  barCol: { flex: 1, alignItems: 'center', gap: spacing.xs, height: '100%' },
  barTrack: { flex: 1, width: '100%', justifyContent: 'flex-end' },
  bar: { width: '100%', borderRadius: 6 },
});
