/**
 * What was typed in the search at the top, on its way to the Visitors page. Kept in memory: a visitor's
 * name does not belong in an address, where history and logs would keep it.
 */
let waiting = '';
const listeners = new Set<(q: string) => void>();

export function searchVisitors(q: string) {
  waiting = q;
  listeners.forEach((l) => l(q));
}

export const waitingSearch = () => waiting;

/** While the Visitors page is open it takes each search; nothing stays for the next visit. */
export function onVisitorSearch(l: (q: string) => void) {
  waiting = '';
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
