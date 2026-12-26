import type { MetadataRoute } from 'next';

import { UPDATED } from '~/content/guides';
import { guides } from '~/content/pages';
import { absolute } from '~/lib/seo';

export default function sitemap(): MetadataRoute.Sitemap {
  return ['/', ...guides.map((g) => g.path)].map((path) => ({ url: absolute(path), lastModified: UPDATED }));
}
