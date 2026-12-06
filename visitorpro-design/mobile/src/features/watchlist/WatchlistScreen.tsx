import { zodResolver } from '@hookform/resolvers/zod';
import { router, useCanGoBack } from 'expo-router';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Pressable, StyleSheet, View } from 'react-native';

import { friendlyMessage } from '@/api/errors';
import type { WatchlistEntry } from '@/api/schema';
import { Banner, Button, Card, Chip, EmptyState, Icon, Input, NotAllowedState, QueryView, Screen, Sheet, Text, useToast } from '@/components/ui';
import { formatWhen } from '@/features/visitors/format';
import { t } from '@/i18n';
import { useIsOffline } from '@/lib/network';
import { can } from '@/lib/permissions';
import { useRole } from '@/store/session';
import { colors, radius, spacing } from '@/theme';

import { useAddToWatchlist, useRemoveFromWatchlist, useWatchlist } from './queries';
import { toAddInput, WATCH_REASONS, watchlistSchema, type WatchlistForm } from './rules';

/** Watchlist (admin): people stopped at check-in. Only masked ID numbers are ever shown (rule 1). */
export function WatchlistScreen() {
  const canGoBack = useCanGoBack();
  const role = useRole();
  const allowed = !!role && can(role, 'watchlist.edit');
  const list = useWatchlist(allowed);
  const [removing, setRemoving] = useState<WatchlistEntry | null>(null);

  return (
    <Screen title={t('watchlist.title')} onBack={canGoBack ? () => router.back() : () => router.replace('/home')} testID="watchlist-screen">
      {!allowed ? (
        <NotAllowedState />
      ) : (
        <>
          <Banner tone="danger" icon="shield" text={t('watchlist.info')} />
          <AddForm />
          <QueryView query={list} isEmpty={(p) => p.items.length === 0} empty={<EmptyState icon="shield" title={t('watchlist.empty')} body={t('watchlist.emptyBody')} />}>
            {(page) => (
              <View style={styles.gap} testID="watchlist-list">
                <Text variant="headline">{t('watchlist.blocked', { count: page.items.length })}</Text>
                {page.items.map((w) => (
                  <WatchRow key={w.id} entry={w} onRemove={() => setRemoving(w)} />
                ))}
              </View>
            )}
          </QueryView>
        </>
      )}
      <RemoveSheet entry={removing} onClose={() => setRemoving(null)} />
    </Screen>
  );
}

export const watchName = (w: Pick<WatchlistEntry, 'name' | 'idNumberMasked'>) => w.name ?? t('watchlist.idOnly');

function WatchRow({ entry: w, onRemove }: { entry: WatchlistEntry; onRemove: () => void }) {
  return (
    <Card testID={`watch-${w.id}`}>
      <View style={styles.row}>
        <View style={styles.badge}>
          <Icon name="shield" size={20} color="danger" />
        </View>
        <View style={styles.flex}>
          <Text variant="bodyStrong">{watchName(w)}</Text>
          {w.idNumberMasked ? (
            <Text variant="caption" color="inkSoft" testID={`watch-id-${w.id}`}>
              {t('watchlist.idLine', { id: w.idNumberMasked })}
            </Text>
          ) : null}
          <Text variant="caption" color="danger">
            {w.reason}
          </Text>
          <Text variant="micro" color="muted">
            {t('watchlist.addedBy', { name: w.createdByName, when: formatWhen(w.createdAt) })}
          </Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={t('watchlist.removeLabel', { name: watchName(w) })} onPress={onRemove} hitSlop={8} style={styles.remove} testID={`watch-remove-${w.id}`}>
          <Icon name="close" size={20} color="muted" />
        </Pressable>
      </View>
    </Card>
  );
}

function AddForm() {
  const add = useAddToWatchlist();
  const toast = useToast();
  const offline = useIsOffline();
  const [schema] = useState(watchlistSchema);
  const form = useForm<WatchlistForm>({ resolver: zodResolver(schema), defaultValues: { target: '', reason: null, note: '' } });
  const values = useWatch({ control: form.control });
  const errors = form.formState.errors;
  const [error, setError] = useState<string | null>(null);
  const revalidate = { shouldValidate: form.formState.isSubmitted };

  const submit = (v: WatchlistForm) => {
    setError(null);
    add.mutate(toAddInput(v), {
      onSuccess: (entry) => {
        form.reset();
        toast.show(t('watchlist.added', { name: watchName(entry) }), 'success');
      },
      onError: (e) => setError(friendlyMessage(e)),
    });
  };

  return (
    <Card testID="watchlist-form">
      <View style={styles.gap}>
        <Input
          label={t('watchlist.target')}
          icon="search"
          value={values.target ?? ''}
          onChangeText={(v) => form.setValue('target', v, revalidate)}
          placeholder={t('watchlist.targetPlaceholder')}
          error={errors.target?.message}
          autoCorrect={false}
          testID="watchlist-target"
        />
        <Text variant="label" color="inkSoft">
          {t('watchlist.reason')}
        </Text>
        <View style={styles.chips}>
          {WATCH_REASONS.map((r) => (
            <Chip key={r.key} label={t(r.label)} selected={values.reason === r.key} onPress={() => form.setValue('reason', r.key, revalidate)} />
          ))}
        </View>
        {errors.reason?.message ? (
          <Text variant="caption" color="danger">
            {errors.reason.message}
          </Text>
        ) : null}
        {values.reason === 'other' ? (
          <Input label={t('watchlist.note')} value={values.note ?? ''} onChangeText={(v) => form.setValue('note', v, revalidate)} error={errors.note?.message} multiline testID="watchlist-note" />
        ) : null}
        {error ? (
          <Text variant="caption" color="danger" testID="watchlist-error">
            {error}
          </Text>
        ) : null}
        <Button
          label={t('watchlist.add')}
          variant="danger"
          icon="plus"
          loading={add.isPending}
          disabled={offline}
          onPress={() => void form.handleSubmit(submit)()}
          testID="watchlist-add"
        />
      </View>
    </Card>
  );
}

function RemoveSheet({ entry, onClose }: { entry: WatchlistEntry | null; onClose: () => void }) {
  const remove = useRemoveFromWatchlist();
  const toast = useToast();
  return (
    <Sheet visible={!!entry} onClose={onClose} title={entry ? t('watchlist.removeTitle', { name: watchName(entry) }) : undefined}>
      <View style={styles.gap} testID="watchlist-remove-sheet">
        <Text variant="bodySmall" color="muted">
          {t('watchlist.removeBody')}
        </Text>
        <Button
          label={t('watchlist.removeConfirm')}
          variant="danger"
          loading={remove.isPending}
          onPress={() =>
            entry &&
            remove.mutate(entry.id, {
              onSuccess: () => {
                toast.show(t('watchlist.removed', { name: watchName(entry) }), 'success');
                onClose();
              },
              onError: (e) => toast.show(friendlyMessage(e), 'warning'),
            })
          }
          testID="watchlist-remove-confirm"
        />
        <Button label={t('common.cancel')} variant="line" onPress={onClose} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.md },
  flex: { flex: 1, gap: 2 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  badge: { width: 42, height: 42, borderRadius: radius.chipRect, backgroundColor: colors.dangerSoft, alignItems: 'center', justifyContent: 'center' },
  remove: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
