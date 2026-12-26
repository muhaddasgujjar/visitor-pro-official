import Link from 'next/link';

import { topics } from '~/content/guides';
import { css } from '~/lib/css';
import { site } from '~/lib/site';

/** The page lifts off like a lid and the footer waits underneath. */
export function Footer({ base = '' }: { base?: '' | '/' }) {
  return (
    <footer className="vp-foot">
      <div className="vp-foot-in">
        <div className="vp-foot-top">
          <div>
            <div className="vp-foot-t">Visitor management for gates, front desks and loading bays.</div>
            <div className="vp-foot-btns">
              <a href={`${base}#start`}>Get started</a>
              <a href={site.consoleUrl}>Console sign in</a>
            </div>
          </div>
          <nav className="vp-foot-cols" aria-label="Footer">
            <div>
              <a href={`${base}#how`}>How it works</a>
              <a href={`${base}#app`}>Mobile app</a>
              <a href={`${base}#console`}>Web console</a>
            </div>
            <div>
              <a href={`${base}#orgs`}>Organizations</a>
              <a href={`${base}#roles`}>Who uses it</a>
              <a href={`${base}#security`}>Security</a>
            </div>
            <div>
              {topics.map((g) => (
                <Link key={g.path} href={g.path} prefetch={false}>
                  {g.name}
                </Link>
              ))}
            </div>
          </nav>
        </div>
        <div className="vp-foot-line" />
        <div className="vp-foot-small">
          <span>Built by Halyx Technologies.</span>
          <span>
            <a href="#top">Back to top ↑</a>
          </span>
        </div>
      </div>
      <div className="vp-fname" role="img" aria-label="Visitor Pro">
        {[...'Visitor Pro'].map((letter, i) =>
          letter === ' ' ? (
            <span key={i} className="vp-fsp" />
          ) : (
            <span key={i} className="vp-fl" style={css({ '--n': i })}>
              <b>{letter}</b>
            </span>
          ),
        )}
      </div>
    </footer>
  );
}
