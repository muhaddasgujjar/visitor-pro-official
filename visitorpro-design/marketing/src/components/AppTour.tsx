'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';

import { TOUR_SCREENS } from '~/components/TourScreens';
import { tourSteps } from '~/content/tour';
import { prefersReducedMotion } from '~/lib/motion';

const STEPS = tourSteps.length;
const STEP_MS = 6000;
/** Scroll distance per step while the phone is pinned. Goes with the height of .vp-apptrack.vp-sm. */
const STEP_PX = 420;

const dotStyle = (on: boolean): CSSProperties => ({ height: '8px', borderRadius: '8px', border: 0, padding: 0, transition: 'all .25s ease', width: on ? '24px' : '8px', background: on ? '#2456E8' : '#C3D2F5' });

const rowStyle = (on: boolean): CSSProperties => ({
  display: 'flex',
  alignItems: 'flex-start',
  gap: '16px',
  width: '100%',
  boxSizing: 'border-box',
  padding: '10px 18px 14px 12px',
  borderRadius: '22px',
  textAlign: 'left',
  border: `1.5px solid ${on ? 'var(--line2)' : 'transparent'}`,
  background: on ? 'var(--bg2)' : 'transparent',
});

const iconStyle = (on: boolean): CSSProperties => ({
  flex: 'none',
  width: '44px',
  height: '44px',
  borderRadius: '50%',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  position: 'relative',
  zIndex: 1,
  border: `1.5px solid ${on ? '#2456E8' : 'var(--line2)'}`,
  background: on ? '#2456E8' : 'var(--surface)',
  color: on ? '#fff' : 'var(--acc-d)',
  boxShadow: on ? '0 12px 22px -8px rgba(36,86,232,.7)' : 'none',
  transition: 'all .3s ease',
});

/** Where the pinned block sticks, in pixels from the top of the window. */
const stickyTop = (track: HTMLElement) => parseFloat(getComputedStyle(track.firstElementChild!).top) || 16;

/**
 * The seven-step tour. On wide windows the phone is pinned and the step follows the scroll;
 * elsewhere it plays by itself until the visitor picks a step or pauses it.
 */
export function AppTour() {
  const trackRef = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const [auto, setAuto] = useState(true);
  const [pinned, setPinned] = useState(false);
  /** Null until the observer runs, so the text is readable without JavaScript. */
  const [revealed, setRevealed] = useState<boolean | null>(null);
  const playing = auto && !pinned;
  const Screen = TOUR_SCREENS[current]!;

  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const track = trackRef.current;
      if (!track) return;
      const wide = window.innerWidth > 900;
      setPinned(wide);
      if (!wide || !track.classList.contains('vp-sm')) return;
      const scrolled = stickyTop(track) - track.getBoundingClientRect().top;
      setCurrent(Math.max(0, Math.min(STEPS - 1, Math.round(scrolled / STEP_PX))));
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(measure);
    };
    schedule();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, []);

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => setCurrent((current + 1) % STEPS), STEP_MS);
    return () => clearTimeout(timer);
  }, [playing, current]);

  useEffect(() => {
    const observer = new IntersectionObserver((entries) => setRevealed(entries.at(-1)!.isIntersecting), { rootMargin: '0px 0px -30% 0px' });
    observer.observe(trackRef.current!);
    return () => observer.disconnect();
  }, []);

  const goTo = useCallback(
    (step: number) => {
      const track = trackRef.current;
      if (pinned && track) {
        const top = track.getBoundingClientRect().top + window.scrollY - stickyTop(track) + step * STEP_PX + 4;
        window.scrollTo({ top, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
        return;
      }
      setCurrent(step);
      setAuto(false);
    },
    [pinned],
  );
  const previous = () => goTo(pinned ? Math.max(0, current - 1) : (current + STEPS - 1) % STEPS);
  const next = () => goTo(pinned ? Math.min(STEPS - 1, current + 1) : (current + 1) % STEPS);

  return (
  <div ref={trackRef} data-tx={revealed === null ? undefined : revealed ? '1' : '0'} className={pinned ? 'vp-apptrack vp-sm' : 'vp-apptrack'} style={{ marginTop: '56px' }}>
    <div className="vp-appstick">
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'center', gap: '40px 64px' }}>
        <div className="vp-tourstage" style={{ flex: 'none', position: 'relative', width: '520px', height: '690px' }}>
          <div className="vp-rip" style={{ width: '330px', height: '330px' }} />
          <div className="vp-rip" style={{ width: '430px', height: '430px' }} />
          <div className="vp-rip" style={{ width: '530px', height: '530px' }} />
          <div className="vp-rip vp-rip-go" style={{ width: '330px', height: '330px', animationDelay: '0s' }} />
          <div className="vp-rip vp-rip-go" style={{ width: '330px', height: '330px', animationDelay: '1.6s' }} />
          <div className="vp-lite vp-phonef" style={{ position: 'absolute', left: '115px', top: '20px', width: '290px', height: '580px', background: '#0F1B3D', borderRadius: '42px', padding: '10px', boxSizing: 'border-box', boxShadow: 'inset 0 0 0 2px #24345F,0 50px 70px -30px rgba(15,27,61,.6)' }}>
            <div style={{ position: 'absolute', left: '50%', top: '14px', marginLeft: '-34px', width: '68px', height: '6px', borderRadius: '6px', background: '#24345F', zIndex: 3 }} />
            <div style={{ position: 'relative', width: '100%', height: '100%', borderRadius: '33px', overflow: 'hidden', background: 'var(--bg2)' }}>
                <Screen />
            </div>
          </div>
          <div style={{ position: 'absolute', left: 0, right: 0, top: '626px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '14px' }}>
            <button className="vp-pager" onClick={previous} aria-label="Previous screen" style={{ width: '40px', height: '40px', borderRadius: '50%', background: 'var(--surface)', border: '1.5px solid #CFDCFB', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1B3FB8" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
              {tourSteps.map((step, i) => (
                <button key={step.label} className="vp-tdot" onClick={() => goTo(i)} aria-label={`Go to ${step.label}`} aria-pressed={i === current} style={dotStyle(i === current)} />
              ))}
            </div>
            <button className="vp-pager" onClick={next} aria-label="Next screen" style={{ width: '40px', height: '40px', borderRadius: '50%', background: '#2456E8', border: '1.5px solid #2456E8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
            </button>
          </div>
          <div className="vp-ts vp-tourstep" style={{ position: 'absolute', left: 0, right: 0, top: '672px', textAlign: 'center', fontSize: '13px', fontWeight: 700, color: 'var(--muted)' }}>Step {current + 1} of {STEPS} ·{' '}{pinned ? (
                  <span>Scroll to explore</span>
                ) : (
                  <button onClick={() => setAuto(!auto)} style={{ fontSize: '13px', fontWeight: 800, color: 'var(--acc)', textDecoration: 'underline', background: 'none', border: 0, padding: 0 }}>{auto ? 'Pause tour' : 'Play tour'}</button>
                )}</div>
        </div>
        <div style={{ flex: '1 1 420px', maxWidth: '540px', minWidth: 0, minHeight: '700px' }}>
          <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {tourSteps.map((step, i) => (
              <li key={step.label} style={{ position: 'relative', marginBottom: '8px' }}>
                {i < STEPS - 1 && <span style={{ position: 'absolute', left: '34px', top: '54px', bottom: '-14px', width: '2px', background: 'var(--line)', zIndex: 0 }} />}
                <button className="vp-pick" onClick={() => goTo(i)} aria-pressed={i === current} style={rowStyle(i === current)}>
                  <span style={iconStyle(i === current)}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={step.icon} /></svg>
                  </span>
                  <span style={{ display: 'block', flex: 1, minWidth: 0, textAlign: 'left' }}>
                    <span style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '4px 10px', minHeight: '44px' }}>
                      <span className="vp-ts" style={{ fontSize: '18px', fontWeight: 800, color: 'var(--ink)' }}>{step.label}</span>
                      <span className="vp-ts" style={{ background: 'var(--tint)', color: 'var(--acc-d)', fontSize: '11.5px', fontWeight: 800, borderRadius: '999px', padding: '3px 10px' }}>{step.who}</span>
                    </span>
                    <span style={i === current ? { display: 'block', paddingBottom: '2px' } : { display: 'none' }}>
                      <span className="vp-ts" style={{ display: 'block', fontSize: '16px', fontWeight: 800, color: 'var(--ink)' }}>{step.title}</span>
                      <span className="vp-ts" style={{ display: 'block', marginTop: '6px', fontSize: '15px', lineHeight: 1.55, color: 'var(--body)', fontWeight: 500 }}>{step.text}</span>
                      <span style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '12px' }}>
                        {step.points.map((point) => (
                          <span key={point} className="vp-ts" style={{ display: 'flex', gap: '10px', fontSize: '14.5px', lineHeight: 1.45, fontWeight: 600, color: 'var(--ink)' }}><svg style={{ flex: 'none', marginTop: '2px' }} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1F9B73" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>{point}</span>
                        ))}
                      </span>
                      {i === current && playing && (
                            <span style={{ display: 'block', marginTop: '14px', height: '3px', borderRadius: '3px', background: '#DCE5FA', overflow: 'hidden' }}>
                              <span className="vp-tour-progress" />
                            </span>
                          )}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  </div>
  );
}
