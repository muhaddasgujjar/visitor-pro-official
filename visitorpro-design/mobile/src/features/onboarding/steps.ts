import { z } from 'zod';

import { nameRule, phoneRule } from '@/features/auth/forms';
import { t } from '@/i18n';

import type { OnboardingDraft, StepId } from './draft';

/** What each step must have before Continue moves on. Returns field -> message. */
export function validateStep(step: StepId, d: OnboardingDraft): Record<string, string> {
  const errors: Record<string, string> = {};
  const check = (field: string, schema: z.ZodType, value: unknown) => {
    const r = schema.safeParse(value);
    if (!r.success) errors[field] = r.error.issues[0]?.message ?? t('validation.required');
  };
  if (step === 'profile') {
    check('name', nameRule, d.profile.name);
    check('phone', phoneRule, d.profile.phone);
  }
  if (step === 'org' && d.orgMode === 'create') {
    check('orgName', z.string().trim().min(2, { error: () => t('validation.orgName') }), d.org.name);
    if (!d.org.type) errors.orgType = t('validation.orgType');
  }
  if (step === 'site') check('siteName', z.string().trim().min(2, { error: () => t('validation.siteName') }), d.siteName);
  if (step === 'policies' && !d.terms) errors.terms = t('validation.terms');
  return errors;
}
