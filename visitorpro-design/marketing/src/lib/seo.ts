import type { Metadata } from 'next';

import { site } from '~/lib/site';

export const absolute = (path: string) => new URL(path, site.url).href;

/** The company, as its own site describes it (halyxtechnologies.com): the same @id joins the two. */
const COMPANY = 'https://www.halyxtechnologies.com';
const ids = { company: `${COMPANY}/#organization`, website: absolute('/#website'), app: absolute('/#software') };

export type Faq = { q: string; a: string };
type Page = { path: string; title: string; description: string };

/** Title, description, canonical address and link preview of one page. */
export function pageMetadata({ path, title, description }: Page): Metadata {
  const image = { url: ogPath(path), width: 1200, height: 630, alt: title };
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: 'website', url: path, siteName: site.name, locale: 'en_US', title, description, images: [image] },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  };
}

/** '/' → '/og/home.png', '/a/b' → '/og/a--b.png' (made in app/og/[file]/route.tsx). */
export const ogPath = (path: string) => `/og/${path === '/' ? 'home' : path.slice(1).replaceAll('/', '--')}.png`;

const company = {
  '@type': 'Organization',
  '@id': ids.company,
  name: 'Halyx Technologies',
  url: COMPANY,
  logo: { '@type': 'ImageObject', url: `${COMPANY}/icon.svg` },
  sameAs: [
    'https://www.linkedin.com/company/halyx-technologies/',
    'https://x.com/HalyxOfficial',
    'https://www.instagram.com/halyxtechnologies_official',
    'https://www.tiktok.com/@halyx.technologies',
  ],
};

const website = {
  '@type': 'WebSite',
  '@id': ids.website,
  url: absolute('/'),
  name: site.name,
  alternateName: 'Visitor Pro',
  inLanguage: 'en',
  publisher: { '@id': ids.company },
};

/** Only what the product does today. No price, rating or review: there is none to state yet. */
const software = {
  '@type': 'SoftwareApplication',
  '@id': ids.app,
  name: site.name,
  alternateName: 'Visitor Pro',
  description: site.description,
  url: absolute('/'),
  image: absolute('/logo.png'),
  applicationCategory: 'BusinessApplication',
  applicationSubCategory: 'Visitor management software',
  operatingSystem: site.apkUrl || site.googlePlayUrl ? 'Android 7 or later, web browser' : 'Web browser',
  ...(site.googlePlayUrl || site.apkUrl ? { downloadUrl: absolute((site.googlePlayUrl ?? site.apkUrl)!) } : {}),
  featureList: [
    'Visitor registration and pre-registration',
    'Signed QR gate passes',
    'Check-in and check-out with entry time, gate and guard',
    'Pass checks without an internet connection',
    'Vehicle and equipment passes with return checks',
    'Host approval requests',
    'Overstay and watchlist alerts',
    'Emergency roll call',
    'Reports with PDF export',
    'Append-only audit log',
  ],
  publisher: { '@id': ids.company },
};

/** Everything about one page as a single connected graph. */
export function pageGraph({ path, title, description, trail, faqs }: Page & { trail?: { name: string; path: string }[]; faqs?: Faq[] }) {
  const url = absolute(path);
  return {
    '@context': 'https://schema.org',
    '@graph': [
      company,
      website,
      software,
      {
        '@type': 'WebPage',
        '@id': `${url}#webpage`,
        url,
        name: title,
        description,
        inLanguage: 'en',
        isPartOf: { '@id': ids.website },
        about: { '@id': ids.app },
        primaryImageOfPage: { '@type': 'ImageObject', url: absolute(ogPath(path)), width: 1200, height: 630 },
        ...(trail ? { breadcrumb: { '@id': `${url}#breadcrumb` } } : {}),
      },
      ...(trail
        ? [
            {
              '@type': 'BreadcrumbList',
              '@id': `${url}#breadcrumb`,
              itemListElement: trail.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, item: absolute(t.path) })),
            },
          ]
        : []),
      ...(faqs
        ? [
            {
              '@type': 'FAQPage',
              '@id': `${url}#faq`,
              isPartOf: { '@id': `${url}#webpage` },
              mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
            },
          ]
        : []),
    ],
  };
}
