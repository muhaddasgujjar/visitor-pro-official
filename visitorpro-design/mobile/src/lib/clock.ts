/**
 * The phone's clock, behind one seam so screens that depend on the time of day (the tools screen's
 * visiting hours) can be tested with a fixed time.
 */
export const clock = {
  now: (): Date => new Date(),
};
