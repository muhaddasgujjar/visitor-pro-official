/**
 * Walk-in registration rules: the same ones the mobile app applies at the gate
 * (mobile/src/features/visitors/register/rules.ts) and the API enforces.
 */
import type { CreateVisitInput, IdType, RegistrationCheck, Settings, Visit } from '@/api/schema';
import { CONSENT_POLICY_VERSION } from '@/features/visitors/consent';
import { formatCnicInput, isValidCnic, isValidMobile } from '@/lib/validation';

import type { TranslationKey } from '~/i18n';

export const ID_TYPES: readonly IdType[] = ['cnic', 'passport', 'licence'];

export type WalkInDraft = {
  name: string;
  phone: string;
  company: string;
  hostId: string;
  purpose: string;
  idType: IdType;
  idNumber: string;
  idPhoto: Blob | null;
  photo: Blob | null;
  consent: boolean;
};

export const blankWalkIn = (hostId: string): WalkInDraft => ({
  name: '',
  phone: '',
  company: '',
  hostId,
  purpose: '',
  idType: 'cnic',
  idNumber: '',
  idPhoto: null,
  photo: null,
  consent: false,
});

/** The organization's rules that shape the form (never hard-coded: they come from GET /settings). */
export type WalkInPolicy = Pick<Settings, 'requireIdScan' | 'photoPolicy' | 'consent'>;
export type WalkInProblem = { field: keyof WalkInDraft; message: TranslationKey };

/** What is still missing or wrong, in the order the form shows it. */
export function walkInProblems(d: WalkInDraft, policy: WalkInPolicy): WalkInProblem[] {
  const problems: WalkInProblem[] = [];
  const add = (field: keyof WalkInDraft, message: TranslationKey) => problems.push({ field, message });
  const id = d.idNumber.trim();
  if (d.name.trim().length < 2) add('name', 'walkIn.err.name');
  if (!isValidMobile(d.phone)) add('phone', 'walkIn.err.phone');
  if (!d.hostId) add('hostId', 'walkIn.err.host');
  if (!d.purpose) add('purpose', 'walkIn.err.purpose');
  if (!id) {
    if (policy.requireIdScan) add('idNumber', 'walkIn.err.idNeeded');
  } else if (d.idType === 'cnic' && !isValidCnic(id)) add('idNumber', 'walkIn.err.cnic');
  else if (d.idType !== 'cnic' && id.length < 5) add('idNumber', 'walkIn.err.idShort');
  if (policy.requireIdScan && !d.idPhoto) add('idPhoto', 'walkIn.err.idPhoto');
  if (policy.photoPolicy === 'required' && !d.photo) add('photo', 'walkIn.err.photo');
  if (policy.consent && !d.consent) add('consent', 'walkIn.err.consent');
  return problems;
}

/** As typed: a CNIC gets its dashes, other numbers are upper case. */
export function formatIdInput(type: IdType, raw: string): string {
  return type === 'cnic' ? formatCnicInput(raw) : raw.toUpperCase();
}

/** The registration, without its photo keys (those exist once the photos are uploaded). */
export function walkInInput(d: WalkInDraft, policy: WalkInPolicy, overrideNote?: string): CreateVisitInput {
  const idNumber = d.idNumber.trim();
  return {
    visitor: {
      name: d.name.trim(),
      phone: d.phone.trim(),
      company: d.company.trim() || undefined,
      idType: idNumber ? d.idType : undefined,
      idNumber: idNumber || undefined,
    },
    hostId: d.hostId,
    purpose: d.purpose,
    consent: policy.consent ? d.consent : true,
    consentVersion: policy.consent ? CONSENT_POLICY_VERSION : undefined,
    watchlistOverrideNote: overrideNote?.trim() || undefined,
  };
}

/** Why a registration stopped before the pass was issued. A watchlist match outranks a duplicate. */
export type Stop = { kind: 'duplicate'; visits: Visit[] } | { kind: 'watchlist'; reason: string };

export function stopFor(check: RegistrationCheck): Stop | null {
  if (check.watchlist) return { kind: 'watchlist', reason: check.watchlist.reason };
  return check.duplicates.length > 0 ? { kind: 'duplicate', visits: check.duplicates } : null;
}

/** An override must say why: at least a few words. */
export const MIN_OVERRIDE_NOTE = 5;
export const MAX_OVERRIDE_NOTE = 500;
export const overrideNoteValid = (note: string) => note.trim().length >= MIN_OVERRIDE_NOTE;
