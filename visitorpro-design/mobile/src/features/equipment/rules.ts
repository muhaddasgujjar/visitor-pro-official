import { z } from 'zod';

import type { EquipmentDirection, EquipmentItem, EquipmentPass, PhotoPolicy } from '@/api/schema';
import { t } from '@/i18n';
import { isValidCnic, isValidMobile, isValidPlate, normalizePlate } from '@/lib/validation';

/** Limits shared with the server contract. */
export const MAX_QTY = 999;
export const MAX_PEOPLE = 12;
export const VEHICLE_TYPES = ['Truck', 'Pickup', 'Van', 'Car', 'Bike'] as const;
type VehicleType = (typeof VEHICLE_TYPES)[number];

/** The stored vehicle type is English data; known types are translated for display. */
export function vehicleLabel(type: string): string {
  return (VEHICLE_TYPES as readonly string[]).includes(type) ? t(`eq.vehicle.${type as VehicleType}`) : type;
}

// ---------- Steppers ----------

/** A stepper value moved by `delta`, kept within [min, max]. */
export function step(value: number, delta: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value + delta));
}

export type DraftItem = { key: string; name: string; qty: number };
export type AddItemResult = { items: DraftItem[]; error: null } | { items: DraftItem[]; error: 'name' | 'qty' };

/**
 * Adds an item to the load list. The name is required and the quantity is 1 to MAX_QTY; adding a
 * name already on the list (any case) adds to its quantity instead of a second row.
 */
export function addItem(items: DraftItem[], name: string, qty: number, key: string): AddItemResult {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean) return { items, error: 'name' };
  if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) return { items, error: 'qty' };
  const same = items.find((i) => i.name.toLowerCase() === clean.toLowerCase());
  if (same) return { items: items.map((i) => (i === same ? { ...i, qty: Math.min(MAX_QTY, i.qty + qty) } : i)), error: null };
  return { items: [...items, { key, name: clean, qty }], error: null };
}

/** An item row's minus and plus: the quantity stays 1 to MAX_QTY (remove the row to drop it). */
export function changeQty(items: DraftItem[], key: string, delta: number): DraftItem[] {
  return items.map((i) => (i.key === key ? { ...i, qty: step(i.qty, delta, 1, MAX_QTY) } : i));
}

export function removeItem(items: DraftItem[], key: string): DraftItem[] {
  return items.filter((i) => i.key !== key);
}

// ---------- Photo policy ----------

export type PhotoNeed = 'hidden' | 'optional' | 'required';

/** Off hides the photo step, Optional lets the user skip it, Required blocks until the photos exist. */
export function photoNeed(policy: PhotoPolicy): PhotoNeed {
  return policy === 'off' ? 'hidden' : policy;
}

export type EntryPhotos = { vehicle: string | null; load: string | null };

/** Issuing is blocked only when the policy is Required and the vehicle or the load photo is missing. */
export function entryPhotosReady(policy: PhotoPolicy, photos: EntryPhotos): boolean {
  return policy !== 'required' || (!!photos.vehicle && !!photos.load);
}

/** The photos sent with the pass: none when the policy is Off. */
export function entryPhotosToSend(policy: PhotoPolicy, photos: EntryPhotos): string[] {
  if (policy === 'off') return [];
  return [photos.vehicle, photos.load].filter((u): u is string => !!u);
}

export function returnPhotoReady(policy: PhotoPolicy, photo: string | null, partial: boolean): boolean {
  return partial || policy !== 'required' || !!photo;
}

// ---------- New pass form ----------

export function newPassSchema() {
  return z.object({
    driverName: z.string().trim().min(2, t('eq.err.driverName')),
    driverCnic: z.string().refine(isValidCnic, t('eq.err.cnic')),
    phone: z.string().refine(isValidMobile, t('eq.err.phone')),
    plate: z.string().refine(isValidPlate, t('eq.err.plate')),
    vehicleType: z.string().min(1, t('eq.err.vehicleType')),
    people: z.number().int().min(1).max(MAX_PEOPLE),
    helper: z.string(),
    purpose: z.string().min(1, t('eq.err.purpose')),
    direction: z.enum(['in', 'out']),
  });
}
export type NewPassForm = {
  driverName: string;
  driverCnic: string;
  phone: string;
  plate: string;
  vehicleType: string;
  people: number;
  helper: string;
  purpose: string;
  direction: EquipmentDirection;
};

/** The plate as typed, shown upper case; it is normalized (LEA-5521) when the pass is issued. */
export function plateInput(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9 -]/g, '').slice(0, 14);
}
export { normalizePlate };

// ---------- Return check ----------

/** What is still out for an item: listed minus what earlier (partial) return checks counted. */
export function stillOut(item: EquipmentItem): number {
  return item.qtyExpected - (item.qtyReturned ?? 0);
}

export type LineState = { kind: 'uncounted' } | { kind: 'matches' } | { kind: 'short'; by: number } | { kind: 'extra'; by: number };

export function lineState(item: EquipmentItem, counted: number | null): LineState {
  if (counted === null) return { kind: 'uncounted' };
  const diff = counted - stillOut(item);
  if (diff === 0) return { kind: 'matches' };
  return diff < 0 ? { kind: 'short', by: -diff } : { kind: 'extra', by: diff };
}

export type ReturnDraft = {
  counts: Record<string, number | null>;
  /** Each vehicle check answered Yes (true) or No (false); null until answered. */
  checks: (boolean | null)[];
  photo: string | null;
  note: string;
  partial: boolean;
};

export type ReturnOutcome = 'verified' | 'issue' | 'partial';
export type ReturnProblem = 'count' | 'checks' | 'photo' | 'note' | 'partialNothingLeft' | 'partialExtra' | 'partialChecks';

export type ReturnEvaluation = {
  counted: number;
  total: number;
  mismatch: boolean;
  outcome: ReturnOutcome;
  /** The first thing that blocks the submit, in the order the screen shows them. */
  problem: ReturnProblem | null;
};

/**
 * The return check rules (PRD section 5): every item counted; all three vehicle checks answered
 * (a failed one is a mismatch); the return photo per policy; a note when anything differs. All counts
 * matching gives Verified, otherwise Issue. A partial return counts what came back now and keeps the
 * pass open for the rest: it cannot have extra items or a failed check, and something must stay out.
 */
export function evaluateReturn(pass: Pick<EquipmentPass, 'items'>, draft: ReturnDraft, policy: PhotoPolicy): ReturnEvaluation {
  const checksAnswered = draft.checks.length === 3 && draft.checks.every((c) => c !== null);
  const open = pass.items.filter((i) => stillOut(i) > 0 || draft.counts[i.id] !== undefined);
  const states = open.map((i) => lineState(i, draft.counts[i.id] ?? null));
  const counted = states.filter((s) => s.kind !== 'uncounted').length;
  const anyDiff = states.some((s) => s.kind === 'short' || s.kind === 'extra');
  const checksFailed = draft.checks.some((c) => c === false);
  const mismatch = !draft.partial && (anyDiff || checksFailed);
  const outcome: ReturnOutcome = draft.partial ? 'partial' : mismatch ? 'issue' : 'verified';
  let problem: ReturnProblem | null = null;
  if (counted < open.length) problem = 'count';
  else if (draft.partial && states.some((s) => s.kind === 'extra')) problem = 'partialExtra';
  else if (draft.partial && !states.some((s) => s.kind === 'short')) problem = 'partialNothingLeft';
  else if (!checksAnswered) problem = 'checks';
  else if (draft.partial && checksFailed) problem = 'partialChecks';
  else if (!returnPhotoReady(policy, draft.photo, draft.partial)) problem = 'photo';
  else if (mismatch && !draft.note.trim()) problem = 'note';
  return { counted, total: open.length, mismatch, outcome, problem };
}
