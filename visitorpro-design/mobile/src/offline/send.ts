import { api } from '@/api';
import type { CreateVisitResponse, EquipmentPass, UploadPurpose } from '@/api/schema';
import { readPhoto } from '@/lib/photo';

import type { EquipmentCreatePayload, EquipmentReturnPayload, QueueItem, QueuePayload, RegisterPayload, VisitPayload, MarkSafePayload } from './types';

type SendOptions = { orgId: string; idempotencyKey: string; localAt?: string };

/** A kept photo file is gone (storage cleared, app data restored): waiting will not bring it back. */
export class PhotoMissingError extends Error {
  constructor(readonly uri: string) {
    super('A photo kept for this item is no longer on the phone');
    this.name = 'PhotoMissingError';
  }
}

async function uploadPhoto(purpose: UploadPurpose, uri: string, orgId: string): Promise<string> {
  // Read first: no upload slot is asked for a photo that is not there.
  let photo: Blob;
  try {
    photo = await readPhoto(uri);
  } catch {
    throw new PhotoMissingError(uri);
  }
  const signed = await api.files.signUpload({ purpose, contentType: 'image/jpeg' }, { orgId });
  await api.files.put(signed.uploadUrl, photo, 'image/jpeg');
  return signed.key;
}

/**
 * Registers a walk-in: uploads the ID photo and the visitor photo side by side (each upload is a few
 * round trips to a distant server, so running them together roughly halves the wait), then creates the
 * visit. The keys that did upload are handed to `saved` before any failure is passed on, so after a
 * dropped connection only what is missing is sent. Used live and by the offline queue; `localAt` is set
 * only for a registration saved offline.
 */
export async function sendRegistration(
  payload: RegisterPayload,
  { orgId, idempotencyKey, localAt }: SendOptions,
  saved?: (next: RegisterPayload) => Promise<void>,
): Promise<CreateVisitResponse> {
  let p = payload;
  const idUpload = p.idPhoto && !p.idPhoto.key ? uploadPhoto('id_image', p.idPhoto.uri, orgId) : null;
  const photoUpload = p.photo && !p.photo.key ? uploadPhoto('visitor_photo', p.photo.uri, orgId) : null;
  if (idUpload || photoUpload) {
    const [idKey, photoKey] = await Promise.allSettled([idUpload, photoUpload]);
    if (p.idPhoto && idKey.status === 'fulfilled' && idKey.value) p = { ...p, idPhoto: { ...p.idPhoto, key: idKey.value } };
    if (p.photo && photoKey.status === 'fulfilled' && photoKey.value) p = { ...p, photo: { ...p.photo, key: photoKey.value } };
    if (p !== payload) await saved?.(p);
    // A missing photo file outranks a network error: waiting will not bring the file back.
    const failures = [idKey, photoKey].filter((r): r is PromiseRejectedResult => r.status === 'rejected').map((r) => r.reason as unknown);
    if (failures.length) throw failures.find((e) => e instanceof PhotoMissingError) ?? failures[0];
  }
  return api.visits.create(
    { ...p.input, idImageKey: p.idPhoto?.key ?? undefined, photoKey: p.photo?.key ?? undefined, at: localAt },
    { orgId, idempotencyKey },
  );
}

/** Issues an equipment pass: uploads each kept photo once (keys written back), then creates the pass. */
export async function sendEquipmentCreate(
  payload: EquipmentCreatePayload,
  { orgId, idempotencyKey, localAt }: SendOptions,
  saved?: (next: EquipmentCreatePayload) => Promise<void>,
): Promise<EquipmentPass> {
  let p = payload;
  for (let i = 0; i < p.photos.length; i++) {
    const photo = p.photos[i]!;
    if (photo.key) continue;
    const key = await uploadPhoto('equipment_entry', photo.uri, orgId);
    p = { ...p, photos: p.photos.map((x, j) => (j === i ? { ...x, key } : x)) };
    await saved?.(p);
  }
  return api.equipment.create({ ...p.input, entryPhotoKeys: p.photos.map((x) => x.key!), at: localAt }, { orgId, idempotencyKey });
}

/** Sends a return check: the return photo first (once), then the counts. */
export async function sendEquipmentReturn(
  payload: EquipmentReturnPayload,
  { orgId, idempotencyKey, localAt }: SendOptions,
  saved?: (next: EquipmentReturnPayload) => Promise<void>,
): Promise<EquipmentPass> {
  let p = payload;
  if (p.photo && !p.photo.key) {
    p = { ...p, photo: { ...p.photo, key: await uploadPhoto('equipment_return', p.photo.uri, orgId) } };
    await saved?.(p);
  }
  return api.equipment.returnCheck(p.passId, { ...p.input, returnPhotoKey: p.photo?.key ?? undefined, at: localAt }, { orgId, idempotencyKey });
}

/** Sends one queued item with its own idempotency key, organization and local time. */
export async function sendItem(item: QueueItem, saved: (next: QueuePayload) => Promise<void>): Promise<void> {
  const opts = { orgId: item.orgId, idempotencyKey: item.idempotencyKey };
  if (item.kind === 'register') {
    await sendRegistration(item.payload as RegisterPayload, { ...opts, localAt: item.localAt }, saved);
    return;
  }
  if (item.kind === 'equipmentCreate') {
    await sendEquipmentCreate(item.payload as EquipmentCreatePayload, { ...opts, localAt: item.localAt }, saved);
    return;
  }
  if (item.kind === 'equipmentReturn') {
    await sendEquipmentReturn(item.payload as EquipmentReturnPayload, { ...opts, localAt: item.localAt }, saved);
    return;
  }
  if (item.kind === 'markSafe') {
    const m = item.payload as MarkSafePayload;
    await api.emergency.markSafe({ eventId: m.eventId, visitId: m.visitId, safe: m.safe, at: item.localAt }, opts);
    return;
  }
  const { visitId, gate } = item.payload as VisitPayload;
  if (item.kind === 'checkIn') await api.visits.checkIn(visitId, { at: item.localAt, gate }, opts);
  else await api.visits.checkOut(visitId, { at: item.localAt, gate }, opts);
}
