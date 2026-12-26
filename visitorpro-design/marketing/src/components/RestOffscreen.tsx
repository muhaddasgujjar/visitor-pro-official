'use client';

import { useEffect } from 'react';

/** The parts of the home page that come and go as one. */
const PARTS = 'main > :not(.vp-afterhero), .vp-afterhero > section';

/**
 * Stops the endless decorative animations of the parts that are out of sight. With all of them running,
 * a tap on a slow phone waited more than half a second. Animations that follow the scroll are left alone.
 */
export function RestOffscreen() {
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          for (const animation of target.getAnimations({ subtree: true })) {
            if (animation.timeline !== document.timeline || animation.effect?.getComputedTiming().iterations !== Infinity) continue;
            if (isIntersecting) animation.play();
            else animation.pause();
          }
        }
      },
      { rootMargin: '200px 0px' },
    );
    document.querySelectorAll(PARTS).forEach((part) => observer.observe(part));
    return () => observer.disconnect();
  }, []);
  return null;
}
