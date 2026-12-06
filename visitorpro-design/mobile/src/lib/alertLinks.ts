import type { AlertTarget } from '@/api/schema';

/** The screen an alert or push opens: the related visitor, pass, equipment pass or list. */
export function hrefForTarget(target: AlertTarget): string {
  switch (target.type) {
    case 'visit':
      return `/visit/${target.id}`;
    case 'pass':
      return `/pass/${target.id}`;
    case 'equipment':
      return `/equipment/${target.id}`;
    case 'emergency':
      return '/emergency';
    case 'requests':
      return '/requests';
    case 'watchlist':
      return '/watchlist';
  }
}
