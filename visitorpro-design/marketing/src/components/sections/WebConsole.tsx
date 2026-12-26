import { ConsolePreview } from '~/components/ConsolePreview';
import { SplitText } from '~/components/SplitText';
import { controlModules, officeModules } from '~/content/console';
import { css } from '~/lib/css';
import { site } from '~/lib/site';

export function WebConsole() {
  return (
    <section id="console" style={{ background: 'var(--bg2)', marginTop: '96px', borderTop: '1px solid var(--line)', borderBottom: '1px solid var(--line)' }}>
      <div className="vp-how-ghost" aria-hidden="true">Web console</div>
      <div style={{ maxWidth: '1240px', margin: '0 auto', padding: '88px 32px' }}>
        <div style={{ maxWidth: '760px' }}>
          <div className="vp-eb" style={{ fontSize: '14px', fontWeight: 800, color: 'var(--acc)', letterSpacing: '.08em', textTransform: 'uppercase' }}>The web console</div>
          <h2 style={{ margin: '12px 0 0', fontSize: 'clamp(32px,4.4vw,44px)', lineHeight: 1.1, letterSpacing: '-.03em', fontWeight: 800, textWrap: 'balance' }}>
            <SplitText kind="wv" text="Run the whole front office *from a browser*." />
          </h2>
          <p style={{ margin: '16px 0 0', fontSize: '18px', lineHeight: 1.6, color: 'var(--body)' }}>
            <SplitText kind="pw" text="For admins and reception. Nothing to install. It works against the same live data as the app, so what a guard scans at the gate shows up here at once." />
          </p>
        </div>
        <ConsolePreview host={new URL(site.consoleUrl).host} />
        <h3 style={{ margin: '72px 0 0', fontSize: '28px', fontWeight: 800, letterSpacing: '-.02em' }}>
          <SplitText kind="wv" text="Eleven modules, one console" />
        </h3>
        <div className="vp-folders">
          <div className="vp-fold" role="group" tabIndex={0} aria-label="Run the front office: 6 modules">
            <div className="vp-fold-back"><span className="vp-fold-tab">Daily work</span></div>
            <div className="vp-fold-files">
              {officeModules.map((m) => (
                <div key={m.n} className="vp-file" style={css({ '--c': m.c, '--r': m.r, '--i': m.i })}>
                  <span className="vp-file-n" style={{ background: m.bg, color: m.fg }}>{m.n}</span>
                  <div className="vp-file-t">{m.title}</div>
                  <div className="vp-file-x">{m.text}</div>
                </div>
              ))}
            </div>
            <div className="vp-fold-front">
              <div className="vp-fold-num">6</div>
              <div>
                <div className="vp-tx vp-fold-name">Run the front office</div>
                <div className="vp-fold-hint">Hover to open the modules</div>
              </div>
            </div>
          </div>
          <div className="vp-fold" role="group" tabIndex={0} aria-label="Report, audit and set up: 5 modules">
            <div className="vp-fold-back"><span className="vp-fold-tab">Insight and control</span></div>
            <div className="vp-fold-files">
              {controlModules.map((m) => (
                <div key={m.n} className="vp-file" style={css({ '--c': m.c, '--r': m.r, '--i': m.i })}>
                  <span className="vp-file-n" style={{ background: m.bg, color: m.fg }}>{m.n}</span>
                  <div className="vp-file-t">{m.title}</div>
                  <div className="vp-file-x">{m.text}</div>
                </div>
              ))}
            </div>
            <div className="vp-fold-front">
              <div className="vp-fold-num">5</div>
              <div>
                <div className="vp-tx vp-fold-name">Report, audit and set up</div>
                <div className="vp-fold-hint">Hover to open the modules</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
