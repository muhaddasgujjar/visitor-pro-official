/** End-of-day times offered in the Organization screen: every 30 minutes from 12:00 to 23:30. */
export const END_OF_DAY_FIRST = 12 * 60;
export const END_OF_DAY_LAST = 23 * 60 + 30;
export const END_OF_DAY_STEP = 30;

const pad = (n: number) => String(n).padStart(2, '0');

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function toHhmm(minutes: number): string {
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

/** The end of day moved one step earlier or later, snapped to the 30-minute grid and kept in range. */
export function shiftEndOfDay(hhmm: string, direction: -1 | 1): string {
  const snapped = Math.round(toMinutes(hhmm) / END_OF_DAY_STEP) * END_OF_DAY_STEP;
  const next = Math.min(END_OF_DAY_LAST, Math.max(END_OF_DAY_FIRST, snapped + direction * END_OF_DAY_STEP));
  return toHhmm(next);
}
