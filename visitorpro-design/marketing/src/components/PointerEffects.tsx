'use client';

import { useEffect, useRef } from 'react';

const TARGETS = '.vp-folder,.vp-oz-card,.vp-pick';

/** The blue dot that follows the mouse over cards, and the tilt of the hero phones. */
export function PointerEffects() {
  const dotRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!window.matchMedia('(hover:hover)').matches) return;
    const dot = dotRef.current!;
    const stage = document.getElementById('vp-stage')!;
    const move = (e: MouseEvent) => {
      if (window.scrollY < window.innerHeight * 1.6) {
        stage.style.setProperty('--mx', (e.clientX / window.innerWidth - 0.5).toFixed(3));
        stage.style.setProperty('--my', (e.clientY / window.innerHeight - 0.5).toFixed(3));
      }
      dot.style.transform = `translate(${e.clientX}px,${e.clientY}px)`;
      dot.classList.toggle('vp-cur-on', e.target instanceof Element && Boolean(e.target.closest(TARGETS)));
      dot.classList.add('vp-cur-show');
    };
    window.addEventListener('mousemove', move, { passive: true });
    return () => window.removeEventListener('mousemove', move);
  }, []);

  return <div ref={dotRef} className="vp-cur" aria-hidden="true" />;
}
