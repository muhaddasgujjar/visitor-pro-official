import { z } from 'zod';

import type { InviteChannel } from '@/api/schema';
import { t } from '@/i18n';
import { isValidEmail, isValidMobile } from '@/lib/validation';

/** Bookable days: today and the next six. */
export const BOOKING_DAYS = 7;
/** Arrival slots: every half hour from 08:00, the last one at 17:30. */
export const FIRST_SLOT_MINUTES = 8 * 60;
export const LAST_SLOT_MINUTES = 17 * 60 + 30;
export const SLOT_STEP_MINUTES = 30;

export const CHANNELS: readonly InviteChannel[] = ['whatsapp', 'sms', 'email'];

const pad = (n: number) => String(n).padStart(2, '0');
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** A day as a key that survives the form (local calendar date). */
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function parseDayKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1);
}

/** Arrival times left on a day, as HH:MM. On today, only slots that have not started. */
export function timeSlots(day: Date, now: Date): string[] {
  const today = dayKey(day) === dayKey(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const out: string[] = [];
  for (let m = FIRST_SLOT_MINUTES; m <= LAST_SLOT_MINUTES; m += SLOT_STEP_MINUTES) {
    if (today && m <= nowMinutes) continue;
    out.push(`${pad(Math.floor(m / 60))}:${pad(m % 60)}`);
  }
  return out;
}

/** The days on offer: a week from today, without today once its last slot has passed. */
export function bookingDays(now: Date, count = BOOKING_DAYS): Date[] {
  const first = startOfDay(now);
  const days = Array.from({ length: count }, (_, i) => new Date(first.getFullYear(), first.getMonth(), first.getDate() + i));
  return timeSlots(days[0]!, now).length ? days : days.slice(1).concat(new Date(first.getFullYear(), first.getMonth(), first.getDate() + count));
}

/** The chosen day and slot as an instant (the phone's time zone). */
export function slotToIso(day: string, slot: string): string {
  const d = parseDayKey(day);
  const [h, m] = slot.split(':').map(Number);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h ?? 0, m ?? 0).toISOString();
}

/** Today, Tomorrow, or a short weekday and date. */
export function dayLabel(day: Date, now: Date): string {
  const diff = Math.round((startOfDay(day).getTime() - startOfDay(now).getTime()) / 86_400_000);
  if (diff === 0) return t('prebook.today');
  if (diff === 1) return t('prebook.tomorrow');
  return day.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
}

export const prebookSchema = z
  .object({
    name: z.string().trim().min(2, { error: () => t('validation.name') }),
    phone: z.string().refine(isValidMobile, { error: () => t('validation.phone') }),
    email: z.string().trim(),
    company: z.string().trim(),
    hostId: z.string().min(1, { error: () => t('register.hostRequired') }),
    purpose: z.string().min(1, { error: () => t('register.purposeRequired') }),
    day: z.string().min(1, { error: () => t('prebook.dayRequired') }),
    time: z.string().min(1, { error: () => t('prebook.timeRequired') }),
    channel: z.enum(['whatsapp', 'sms', 'email'] satisfies InviteChannel[]),
  })
  .superRefine((v, ctx) => {
    if (v.channel === 'email' && !v.email) ctx.addIssue({ code: 'custom', path: ['email'], message: t('prebook.emailRequired') });
    else if (v.email && !isValidEmail(v.email)) ctx.addIssue({ code: 'custom', path: ['email'], message: t('validation.email') });
  });

export type PrebookForm = z.infer<typeof prebookSchema>;
