import { css } from '~/lib/css';
import { site } from '~/lib/site';

/** The page lifts off like a lid and the footer waits underneath. */
export function Footer() {
  return (
    <footer className="vp-foot">
      <div className="vp-foot-in">
        <div className="vp-foot-top">
          <div>
            <div className="vp-foot-t">Visitor management for gates, front desks and loading bays.</div>
            <div className="vp-foot-btns">
              <a href="#start">Get started</a>
              <a href={site.consoleUrl}>Console sign in</a>
            </div>
          </div>
          <nav className="vp-foot-cols" aria-label="Footer">
            <div>
              <a href="#how">How it works</a>
              <a href="#app">Mobile app</a>
              <a href="#console">Web console</a>
            </div>
            <div>
              <a href="#orgs">Organizations</a>
              <a href="#roles">Who uses it</a>
              <a href="#security">Security</a>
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
