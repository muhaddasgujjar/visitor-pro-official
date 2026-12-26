import { useEffect, useState } from 'react';

import { prefersReducedMotion } from '~/lib/motion';

/** Counts up by one every `ms` while active. Stands still for people who ask for reduced motion. */
export function useTicker(ms: number, active = true) {
  const [ticks, setTicks] = useState(0);
  useEffect(() => {
    if (!active || prefersReducedMotion()) return;
    const timer = setInterval(() => setTicks((n) => n + 1), ms);
    return () => clearInterval(timer);
  }, [ms, active]);
  return ticks;
}
