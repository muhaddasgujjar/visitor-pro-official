import type { Metadata } from 'next';

import { Shell } from '~/components/shell';
import { Watchlist } from '~/features/watchlist/watchlist';
import { t } from '~/i18n';

export const metadata: Metadata = { title: t('watchlist.title') };

export default function WatchlistPage() {
  return (
    <Shell title={t('watchlist.title')} needs="watchlist.edit">
      <Watchlist />
    </Shell>
  );
}
