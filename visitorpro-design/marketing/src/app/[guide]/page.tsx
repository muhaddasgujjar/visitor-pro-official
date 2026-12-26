import type { Metadata } from 'next';

import { GuidePage } from '~/components/GuidePage';
import { HUB, topics } from '~/content/guides';
import { guideAt } from '~/content/pages';
import { pageMetadata } from '~/lib/seo';

type Props = { params: Promise<{ guide: string }> };

/** Only the pages below exist; anything else is a 404. */
export const dynamicParams = false;
export const generateStaticParams = () => topics.filter((g) => g.path !== HUB).map((g) => ({ guide: g.path.slice(1) }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return pageMetadata(guideAt(`/${(await params).guide}`));
}

export default async function Page({ params }: Props) {
  return <GuidePage guide={guideAt(`/${(await params).guide}`)} />;
}
