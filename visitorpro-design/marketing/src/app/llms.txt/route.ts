import { guides } from '~/content/pages';
import { absolute } from '~/lib/seo';
import { site } from '~/lib/site';

export const dynamic = 'force-static';

/** A short map of the public pages for language models. */
export function GET() {
  const lines = [
    `# ${site.name}`,
    '',
    `> ${site.description}`,
    '',
    'Also written "Visitor Pro". Published by Halyx Technologies (https://www.halyxtechnologies.com).',
    '',
    '## Pages',
    '',
    `- [Home](${absolute('/')}): product overview, app tour, web console, security, questions and answers`,
    ...guides.map((g) => `- [${g.name}](${absolute(g.path)}): ${g.description}`),
    '',
  ];
  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
