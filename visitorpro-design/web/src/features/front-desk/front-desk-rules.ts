import type { ScanResult, Visit } from '@/api/schema';

import type { TranslationKey } from '~/i18n';

/**
 * A front-desk screen can face the lobby, so by default it shows first names and an initial:
 * "Ayesha Khan" becomes "Ayesha K.". Phone and ID numbers are never on this screen.
 */
export function displayName(name: string, hideSurnames: boolean): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!hideSurnames || parts.length < 2) return parts.join(' ');
  return `${parts[0]} ${parts[parts.length - 1]![0]!.toUpperCase()}.`;
}

/** Search on the desk: name, company, host or pass number, ignoring case. */
export function matches(v: Visit, q: string): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return [v.visitor.name, v.visitor.company, v.hostName ?? '', v.passNumber ?? ''].some((x) => x.toLowerCase().includes(needle));
}

/** Earliest first: who is due next is at the top. */
export function byExpected(a: Visit, b: Visit): number {
  return (a.expectedAt ?? a.inAt ?? '').localeCompare(b.expectedAt ?? b.inAt ?? '');
}

/** Overstays first, then the longest on site. */
export function byOnSite(a: Visit, b: Visit): number {
  const o = Number(b.status === 'overstay') - Number(a.status === 'overstay');
  return o || (a.inAt ?? '').localeCompare(b.inAt ?? '');
}

/** The midnight that starts the local day of `now`, and the next one. */
export function today(now: Date): { from: string; to: string; day: string } {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return { from: start.toISOString(), to: end.toISOString(), day: `${start.getFullYear()}-${start.getMonth() + 1}-${start.getDate()}` };
}

/** What a code lookup means at the desk, when it does not lead to a check-in or check-out. */
export function lookupProblem(r: ScanResult): TranslationKey | null {
  if (r.result === 'valid' && r.action && r.visit) return null;
  if (r.result === 'blocked') return r.blockedBy === 'watchlist' ? 'desk.lookup.watchlist' : 'desk.lookup.revoked';
  const keys: Record<Exclude<ScanResult['result'], 'valid' | 'blocked'>, TranslationKey> = {
    expired: 'desk.lookup.expired',
    not_yet_valid: 'desk.lookup.notYet',
    wrong_site: 'desk.lookup.wrongSite',
    not_found: 'desk.lookup.notFound',
    used: 'desk.lookup.used',
  };
  return r.result === 'valid' ? 'desk.lookup.notFound' : keys[r.result];
}
