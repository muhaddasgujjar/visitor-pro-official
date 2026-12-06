import type { OrgSize, PhotoPolicy, RetentionDays } from '@/api/schema';
import type { OrgType } from '@/features/playbooks/types';
import { readJson, removeKey, storageKeys, writeJson } from '@/lib/storage';

/** first: right after sign-up (profile first). additional: another organization from the switcher. */
export type OnboardingFlow = 'first' | 'additional';
export type StepId = 'profile' | 'org' | 'size' | 'site' | 'policies';

export const STEPS: Record<OnboardingFlow, StepId[]> = {
  first: ['profile', 'org', 'size', 'site', 'policies'],
  additional: ['org', 'size', 'site', 'policies'],
};

export type Policies = {
  requireIdScan: boolean;
  /** off, optional (staff may add one) or required (CLAUDE.md rule 6). */
  photoPolicy: PhotoPolicy;
  hostApproval: boolean;
  consent: boolean;
  retentionDays: RetentionDays;
};

/** Everything typed so far. Holds no secrets, so it lives in plain device storage. */
export type OnboardingDraft = {
  step: StepId;
  orgMode: 'create' | 'join';
  profile: { name: string; phone: string; title: string; avatarPreset: number | null };
  org: { name: string; type: OrgType | null };
  size: OrgSize;
  siteName: string;
  policies: Policies;
  terms: boolean;
  /** One key for the create call, so a retry or a resume never creates the organization twice. */
  createKey: string;
  createdOrgId: string | null;
};

export function newDraft(flow: OnboardingFlow, createKey: string, profile?: Partial<OnboardingDraft['profile']>): OnboardingDraft {
  return {
    step: STEPS[flow][0] as StepId,
    orgMode: 'create',
    profile: { name: profile?.name ?? '', phone: profile?.phone ?? '', title: profile?.title ?? '', avatarPreset: profile?.avatarPreset ?? null },
    org: { name: '', type: null },
    size: '11-50',
    siteName: '',
    policies: { requireIdScan: true, photoPolicy: 'optional', hostApproval: false, consent: true, retentionDays: 90 },
    terms: false,
    createKey,
    createdOrgId: null,
  };
}

export const loadDraft = (userId: string, flow: OnboardingFlow) => readJson<OnboardingDraft>(storageKeys.onboarding(userId, flow));
export const saveDraft = (userId: string, flow: OnboardingFlow, draft: OnboardingDraft) => writeJson(storageKeys.onboarding(userId, flow), draft);
export const clearDraft = (userId: string, flow: OnboardingFlow) => removeKey(storageKeys.onboarding(userId, flow));
