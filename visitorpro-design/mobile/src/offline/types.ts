import type { CreateEquipmentInput, CreateVisitInput, ReturnCheckInput } from '@/api/schema';

/**
 * Writes that work offline (rule 4): check-in and check-out (also after a scan), walk-ins, roll-call
 * marks, and equipment passes (issue and return check).
 */
export type QueueKind = 'checkIn' | 'checkOut' | 'register' | 'markSafe' | 'equipmentCreate' | 'equipmentReturn';

/** A photo kept on the phone until it is uploaded; the key is written back once it is. */
export type KeptPhoto = { uri: string; key: string | null };

/**
 * A walk-in saved offline. Photos stay on the phone as files until the item syncs; once a photo is
 * uploaded its key is written back, so a retry never uploads it twice.
 */
export type RegisterPayload = {
  input: Omit<CreateVisitInput, 'idImageKey' | 'photoKey' | 'at'>;
  idPhoto: { uri: string; key: string | null } | null;
  photo: { uri: string; key: string | null } | null;
};
/** `gate`: the member's site, recorded with the check-in or check-out. */
export type VisitPayload = { visitId: string; gate?: string };
/** A roll-call mark made offline; the event id makes the server refuse it once that emergency has ended. */
export type MarkSafePayload = { eventId: string; visitId: string; safe: boolean };
/** A new equipment pass saved offline, with its vehicle and load photos. */
export type EquipmentCreatePayload = {
  input: Omit<CreateEquipmentInput, 'entryPhotoKeys' | 'at'>;
  photos: KeptPhoto[];
};
/** A return check saved offline. */
export type EquipmentReturnPayload = {
  passId: string;
  passNumber: string;
  input: Omit<ReturnCheckInput, 'returnPhotoKey' | 'at'>;
  photo: KeptPhoto | null;
};
export type QueuePayload = RegisterPayload | VisitPayload | MarkSafePayload | EquipmentCreatePayload | EquipmentReturnPayload;

export type QueueStatus = 'pending' | 'failed';

export type QueueItem = {
  /** Insertion order: items sync in this order. */
  seq: number;
  id: string;
  userId: string;
  orgId: string;
  kind: QueueKind;
  /** The visit the action is for; null for a registration until the server creates the visit. */
  visitId: string | null;
  /** Visitor name, shown in the sync list and notices. */
  label: string;
  payload: QueuePayload;
  idempotencyKey: string;
  /** When the user acted, on the phone's clock. The server keeps it. */
  localAt: string;
  createdAt: string;
  attempts: number;
  status: QueueStatus;
  errorCode: string | null;
  errorMessage: string | null;
};

export type NewQueueItem = Omit<QueueItem, 'seq' | 'attempts' | 'status' | 'errorCode' | 'errorMessage' | 'createdAt'>;

/** The storage behind the queue: SQLite on the phone. */
export type QueueDb = {
  all: () => Promise<QueueItem[]>;
  insert: (item: NewQueueItem) => Promise<QueueItem>;
  update: (id: string, patch: Partial<Pick<QueueItem, 'payload' | 'attempts' | 'status' | 'errorCode' | 'errorMessage' | 'idempotencyKey'>>) => Promise<void>;
  remove: (id: string) => Promise<void>;
};
