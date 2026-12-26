import type { Metadata } from 'next';

import { GuidePage } from '~/components/GuidePage';
import { HUB } from '~/content/guides';
import { industries } from '~/content/industries';
import { guideAt } from '~/content/pages';
import { pageMetadata } from '~/lib/seo';

type Props = { params: Promise<{ industry: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => industries.map((g) => ({ industry: g.path.slice(HUB.length + 1) }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return pageMetadata(guideAt(`${HUB}/${(await params).industry}`));
}

export default async function Page({ params }: Props) {
  return <GuidePage guide={guideAt(`${HUB}/${(await params).industry}`)} />;
}
