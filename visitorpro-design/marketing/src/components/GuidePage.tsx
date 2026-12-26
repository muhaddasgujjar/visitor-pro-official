import '~/app/guide.css';

import Link from 'next/link';

import { FaqList } from '~/components/FaqList';
import { Footer } from '~/components/Footer';
import { Header } from '~/components/Header';
import { JsonLd } from '~/components/JsonLd';
import { ThemeScript } from '~/components/ThemeScript';
import { HUB, type Block, type Guide } from '~/content/guides';
import { industries } from '~/content/industries';
import { guideAt } from '~/content/pages';
import { pageGraph } from '~/lib/seo';
import { site } from '~/lib/site';

/** Home, the software page for the pages below it, and this page. */
function trailOf(guide: Guide) {
  const home = { name: 'Home', path: '/' };
  const here = { name: guide.name, path: guide.path };
  return guide.path.startsWith(`${HUB}/`) ? [home, { name: guideAt(HUB).name, path: HUB }, here] : [home, here];
}

function Part({ block }: { block: Block }) {
  const { h2, text = [], steps, list, table } = block;
  return (
    // Not <section>: the home page styles and animates those.
    <div className="vp-g-part">
      <h2>{h2}</h2>
      {text.map((p) => (
        <p key={p}>{p}</p>
      ))}
      {steps && (
        <ol>
          {steps.map(([name, what]) => (
            <li key={name}>
              <strong>{name}</strong>
              {what}
            </li>
          ))}
        </ol>
      )}
      {list && (
        <ul>
          {list.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
      {table && (
        <div className="vp-g-table" role="region" aria-label={table.caption} tabIndex={0}>
          <table>
            <caption className="vp-sr">{table.caption}</caption>
            <thead>
              <tr>
                {table.head.map((h) => (
                  <th key={h} scope="col">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map(([first, ...cells]) => (
                <tr key={first}>
                  <th scope="row">{first}</th>
                  {cells.map((cell, i) => (
                    <td key={i} data-label={table.head[i + 1]}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const Actions = () => (
  <div className="vp-g-actions">
    {/* The app section says what can be downloaded today. */}
    <a className="vp-btn vp-primary" href={site.apkUrl ?? site.googlePlayUrl ?? '/#app'}>
      {site.apkUrl || site.googlePlayUrl ? 'Get the Android app' : 'See the mobile app'}
    </a>
    <Link className="vp-btn vp-g-second" href="/#how">
      See how it works
    </Link>
  </div>
);

const Links = ({ title, guides }: { title: string; guides: Guide[] }) => (
  <nav className="vp-g-links" aria-label={title}>
    <h2>{title}</h2>
    <ul>
      {guides.map((g) => (
        <li key={g.path}>
          <Link href={g.path} prefetch={false}>
            <strong>{g.name}</strong>
            <span>{g.description}</span>
          </Link>
        </li>
      ))}
    </ul>
  </nav>
);

export function GuidePage({ guide }: { guide: Guide }) {
  const trail = trailOf(guide);
  return (
    <div id="vp-root" className="vp-root" style={{ background: 'var(--bg)', color: 'var(--ink)', overflowX: 'clip' }} suppressHydrationWarning>
      <ThemeScript />
      <JsonLd data={pageGraph({ ...guide, trail, faqs: guide.faqs })} />
      <Header base="/" />
      <div className="vp-lift">
        <main className="vp-guide">
          <nav className="vp-g-trail" aria-label="Breadcrumb">
            <ol>
              {trail.map((t) => (
                <li key={t.path}>{t.path === guide.path ? <span aria-current="page">{t.name}</span> : <Link href={t.path}>{t.name}</Link>}</li>
              ))}
            </ol>
          </nav>
          <h1>{guide.h1}</h1>
          <p className="vp-g-answer">{guide.answer}</p>
          <Actions />
          <div className="vp-g-body">
            {guide.blocks.map((b) => (
              <Part key={b.h2} block={b} />
            ))}
            <div className="vp-g-part">
              <h2>Questions and answers</h2>
              <FaqList faqs={guide.faqs} />
            </div>
          </div>
          {guide.path === HUB && <Links title="By organization" guides={industries} />}
          <Links title="Read next" guides={guide.related.map(guideAt)} />
          <div className="vp-g-end">
            <h2>Try it at your own gate</h2>
            <p>Create an account in the app, choose your kind of organization and add your first gate. Then sign in to the web console with the same account.</p>
            <div className="vp-g-actions">
              <Link className="vp-btn vp-g-white" href="/#start">
                Get started
              </Link>
              <a className="vp-btn vp-g-line" href={site.consoleUrl}>
                Open the web console
              </a>
            </div>
          </div>
        </main>
      </div>
      <Footer base="/" />
    </div>
  );
}
