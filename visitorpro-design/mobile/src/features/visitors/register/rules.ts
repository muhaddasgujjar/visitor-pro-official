import { z } from 'zod';

import type { IdType, PhotoPolicy, RegistrationCheck, Visit } from '@/api/schema';
import { t } from '@/i18n';
import { isValidCnic, isValidMobile } from '@/lib/validation';

export type RegisterStep = 'details' | 'visit' | 'id' | 'photo' | 'consent';

/** The organization rules that shape the flow, from GET /settings and the organization. */
export type RegisterPolicy = { requireIdScan: boolean; photoPolicy: PhotoPolicy; consent: boolean };

/** Steps in order. No photo step when the policy is off; no consent step when the org turned it off. */
export function registrationSteps(policy: RegisterPolicy): RegisterStep[] {
  const steps: RegisterStep[] = ['details', 'visit', 'id'];
  if (policy.photoPolicy !== 'off') steps.push('photo');
  if (policy.consent) steps.push('consent');
  return steps;
}

/** Can the ID step be left? With the ID policy on, the number and an ID photo are both needed. */
export function idStepReady(policy: Pick<RegisterPolicy, 'requireIdScan'>, s: { idNumber: string; idPhoto: string | null }): boolean {
  if (!policy.requireIdScan) return true;
  return s.idNumber.trim() !== '' && s.idPhoto !== null;
}

/**
 * Camera denied: registration is still possible only when the ID policy does not ask for an ID
 * photo (Milestone 3). The visitor photo step follows the photo policy the same way.
 */
export function blockedWithoutCamera(policy: RegisterPolicy, step: 'id' | 'photo'): boolean {
  return step === 'id' ? policy.requireIdScan : policy.photoPolicy === 'required';
}

export function photoStepReady(policy: Pick<RegisterPolicy, 'photoPolicy'>, photo: string | null): boolean {
  return policy.photoPolicy !== 'required' || photo !== null;
}

/** What the pre-check means for the user: go on, warn about a duplicate, or stop at a watchlist match. */
export type CheckOutcome =
  | { kind: 'clear' }
  | { kind: 'duplicate'; visits: Visit[] }
  | { kind: 'watchlist'; reason: string; canOverride: boolean };

export function checkOutcome(check: RegistrationCheck, canOverride: boolean): CheckOutcome {
  if (check.watchlist) return { kind: 'watchlist', reason: check.watchlist.reason, canOverride };
  if (check.duplicates.length > 0) return { kind: 'duplicate', visits: check.duplicates };
  return { kind: 'clear' };
}

/** An override must say why: at least a few words. */
export const MIN_OVERRIDE_NOTE = 5;
export const overrideNoteValid = (note: string) => note.trim().length >= MIN_OVERRIDE_NOTE;


export function registrationSchema(policy: Pick<RegisterPolicy, 'requireIdScan'>) {
  return z
    .object({
      name: z.string().trim().min(2, { error: () => t('validation.name') }),
      phone: z.string().refine(isValidMobile, { error: () => t('validation.phone') }),
      company: z.string().trim(),
      hostId: z.string().min(1, { error: () => t('register.hostRequired') }),
      purpose: z.string().min(1, { error: () => t('register.purposeRequired') }),
      idType: z.enum(['cnic', 'passport', 'licence'] satisfies IdType[]),
      idNumber: z.string().trim(),
    })
    .superRefine((v, ctx) => {
      if (!v.idNumber) {
        if (policy.requireIdScan) ctx.addIssue({ code: 'custom', path: ['idNumber'], message: t('register.idRequired') });
        return;
      }
      if (v.idType === 'cnic' && !isValidCnic(v.idNumber)) ctx.addIssue({ code: 'custom', path: ['idNumber'], message: t('validation.cnic') });
      if (v.idType !== 'cnic' && v.idNumber.length < 5) ctx.addIssue({ code: 'custom', path: ['idNumber'], message: t('register.idShort') });
    });
}

export type RegistrationForm = z.infer<ReturnType<typeof registrationSchema>>;

/** Form fields checked before leaving each step. */
export const STEP_FIELDS: Record<RegisterStep, (keyof RegistrationForm)[]> = {
  details: ['name', 'phone', 'company'],
  visit: ['hostId', 'purpose'],
  id: ['idType', 'idNumber'],
  photo: [],
  consent: [],
};
