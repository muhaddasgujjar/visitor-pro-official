'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { isApiError } from '@/api/errors';
import type { ApiClient } from '@/api/client';
import type { CreateVisitInput, CreateVisitResponse, UploadPurpose } from '@/api/schema';

import { useSession, useSessionApi } from '~/components/providers';

import { stopFor, type Stop } from './walk-in-rules';

const useOrg = () => useSession((s) => s.orgId) ?? '';

/** The organization's visitor policies and its visit purposes. */
export function useWalkInSetup() {
  const { api } = useSessionApi();
  const org = useOrg();
  const settings = useQuery({ queryKey: [org, 'settings'], queryFn: () => api.settings.get(), enabled: !!org });
  const playbook = useQuery({ queryKey: [org, 'playbook'], queryFn: () => api.playbook.get(), enabled: !!org });
  return { settings, playbook };
}

/** Photos already uploaded, so trying again after a dropped connection sends only what is missing. */
const uploaded = new WeakMap<Blob, string>();

/**
 * Registrations (by key) that already passed the check. When the answer to a sent registration is
 * lost, trying again must not find that same visitor and warn about a duplicate.
 */
const checked = new Set<string>();

async function upload(api: ApiClient, purpose: UploadPurpose, photo: Blob | null): Promise<string | undefined> {
  if (!photo) return undefined;
  const known = uploaded.get(photo);
  if (known) return known;
  const signed = await api.files.signUpload({ purpose, contentType: 'image/jpeg' });
  await api.files.put(signed.uploadUrl, photo, 'image/jpeg');
  uploaded.set(photo, signed.key);
  return signed.key;
}

export type Registration = {
  input: CreateVisitInput;
  idPhoto: Blob | null;
  photo: Blob | null;
  /** The person at the desk has seen the duplicate or watchlist warning and chose to go on. */
  cleared: boolean;
  /** One key per registration as filled in: sending it twice registers once. Any change makes a new one. */
  key: string;
};
export type RegistrationResult = { stop: Stop } | { issued: CreateVisitResponse };

/**
 * One walk-in: the duplicate and watchlist check first (so nothing about a stopped visitor is
 * uploaded), then the photos side by side, then the visit with its pass.
 */
export async function registerWalkIn(api: ApiClient, r: Registration): Promise<RegistrationResult> {
  if (!r.cleared && !checked.has(r.key)) {
    const { name, phone, idType, idNumber } = r.input.visitor;
    const stop = stopFor(await api.visits.check({ name, phone, idType, idNumber }));
    if (stop) return { stop };
    checked.add(r.key);
  }
  // Wait for both: one failing must not lose the key of the other.
  const [idImage, photo] = await Promise.allSettled([upload(api, 'id_image', r.idPhoto), upload(api, 'visitor_photo', r.photo)]);
  if (idImage.status === 'rejected') throw idImage.reason;
  if (photo.status === 'rejected') throw photo.reason;
  try {
    return { issued: await api.visits.create({ ...r.input, idImageKey: idImage.value, photoKey: photo.value }, { idempotencyKey: r.key }) };
  } catch (e) {
    // Added to the watchlist since the check: the server has the last word.
    if (isApiError(e) && e.code === 'watchlist_match') return { stop: { kind: 'watchlist', reason: e.message } };
    throw e;
  }
}

export function useRegisterWalkIn() {
  const { api } = useSessionApi();
  const org = useOrg();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (r: Registration) => registerWalkIn(api, r),
    onSuccess: (r) => {
      if (!('issued' in r)) return;
      void qc.invalidateQueries({ queryKey: [org, 'visits'] });
      void qc.invalidateQueries({ queryKey: [org, 'summary'] });
    },
    // The policy may have changed since the form opened (a photo is now required, say): show the new one.
    onError: () => void qc.invalidateQueries({ queryKey: [org, 'settings'] }),
  });
}

/** Sends the visitor their pass. Each press is a new message with a new one-time code. */
export function useSendPass(passId: string) {
  const { api } = useSessionApi();
  return useMutation({
    mutationFn: (channel: 'whatsapp' | 'sms') => api.passes.resend(passId, { channel }, { idempotencyKey: crypto.randomUUID() }),
  });
}
