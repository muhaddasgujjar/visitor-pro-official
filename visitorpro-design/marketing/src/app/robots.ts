import type { MetadataRoute } from 'next';

import { absolute } from '~/lib/seo';

/**
 * Search engines and AI search may read the whole site. GPTBot collects text to train models, which is
 * the owner's decision and not needed for ChatGPT Search (that is OAI-SearchBot): refused until they say yes.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: ['*', 'Googlebot', 'Bingbot', 'OAI-SearchBot', 'PerplexityBot'], allow: '/' },
      { userAgent: 'GPTBot', disallow: '/' },
    ],
    sitemap: absolute('/sitemap.xml'),
  };
}
