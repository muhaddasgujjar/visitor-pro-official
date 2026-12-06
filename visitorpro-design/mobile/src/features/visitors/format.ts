import type { VisitEventType, VisitStatus, VisitStatusFilter } from '@/api/schema';
import type { ColorName } from '@/theme';
import { t, type TranslationKey } from '@/i18n';

/** Filter chips on the visitors list, in canvas order. */
export const VISIT_FILTERS: readonly VisitStatusFilter[] = ['all', 'on_site', 'expected', 'left', 'overstay'];

export const filterLabel: Record<VisitStatusFilter, TranslationKey> = {
  all: 'visitors.filter.all',
  on_site: 'visitors.filter.onSite',
  expected: 'visitors.filter.expected',
  left: 'visitors.filter.left',
  overstay: 'visitors.filter.overstay',
};

type Tone = { label: TranslationKey; fg: ColorName; bg: ColorName };
export const statusTone: Record<VisitStatus, Tone> = {
  on_site: { label: 'visitors.status.onSite', fg: 'success', bg: 'successSoft' },
  expected: { label: 'visitors.status.expected', fg: 'primaryDark', bg: 'primarySoft' },
  left: { label: 'visitors.status.left', fg: 'inkSoft', bg: 'neutralSoft' },
  overstay: { label: 'visitors.status.overstay', fg: 'danger', bg: 'dangerSoft' },
  declined: { label: 'visitors.status.declined', fg: 'inkSoft', bg: 'neutralSoft' },
};

export const timelineLabel: Record<VisitEventType, TranslationKey> = {
  expected: 'visit.timeline.expected',
  registered: 'visit.timeline.registered',
  checked_in: 'visit.timeline.checkedIn',
  checked_out: 'visit.timeline.checkedOut',
  overstay: 'visit.timeline.overstay',
  id_viewed: 'visit.timeline.idViewed',
  watchlist_override: 'visit.timeline.override',
};

/** 9:05 AM style, in the phone's locale. */
export function formatTime(iso: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

/** Time today, or day and time for an earlier visit. */
export function formatWhen(iso: string | null, now = new Date()): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (d.toDateString() === now.toDateString()) return formatTime(iso);
  return `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}, ${formatTime(iso)}`;
}

export function formatMinutes(minutes: number | null): string {
  if (minutes === null) return '–';
  if (minutes < 60) return t('home.minutes', { count: minutes });
  return t('home.hoursMinutes', { h: Math.floor(minutes / 60), m: minutes % 60 });
}

/** The visit's time to show in a list row: arrival, expected time or departure. */
export function rowTime(v: { status: VisitStatus; inAt: string | null; outAt: string | null; expectedAt: string | null }): string {
  if (v.status === 'expected') return formatWhen(v.expectedAt);
  if (v.status === 'left') return formatWhen(v.outAt);
  return formatWhen(v.inAt);
}
