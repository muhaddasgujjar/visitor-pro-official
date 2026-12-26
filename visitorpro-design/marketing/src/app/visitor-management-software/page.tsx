import type { Metadata } from 'next';

import { GuidePage } from '~/components/GuidePage';
import { HUB } from '~/content/guides';
import { guideAt } from '~/content/pages';
import { pageMetadata } from '~/lib/seo';

export const metadata: Metadata = pageMetadata(guideAt(HUB));

export default function Page() {
  return <GuidePage guide={guideAt(HUB)} />;
}
