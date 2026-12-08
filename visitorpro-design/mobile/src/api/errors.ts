import { t, type TranslationKey } from '@/i18n';

import type { ErrorBody, ErrorCode } from './schema';

export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly status: number;

  constructor(code: ErrorCode, message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

export function isApiError(e: unknown): e is ApiError {
  return e instanceof ApiError;
}

export function isErrorBody(value: unknown): value is ErrorBody {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Record<string, unknown>).code === 'string' &&
    typeof (value as Record<string, unknown>).message === 'string'
  );
}

const friendly: Partial<Record<ErrorCode, TranslationKey>> = {
  network: 'errors.network',
  unauthorized: 'errors.unauthorized',
  forbidden: 'errors.forbidden',
  not_found: 'errors.notFound',
  validation: 'errors.validation',
  conflict: 'errors.conflict',
  locked_out: 'errors.lockedOut',
  last_admin: 'errors.lastAdmin',
  idempotency_key_required: 'errors.idempotencyKeyRequired',
  wrong_org: 'errors.wrongOrg',
  username_taken: 'errors.usernameTaken',
  email_taken: 'errors.emailTaken',
  org_name_taken: 'errors.orgNameTaken',
  invalid_code: 'errors.invalidCode',
  member_disabled: 'errors.memberDisabled',
  wrong_password: 'errors.wrongPassword',
  watchlist_match: 'errors.watchlistMatch',
  id_required: 'errors.idRequired',
  photo_required: 'errors.photoRequired',
  equipment_photo_required: 'errors.equipmentPhotoRequired',
  consent_required: 'errors.consentRequired',
  equipment_open: 'errors.equipmentOpen',
  pass_revoked: 'errors.passRevoked',
  invalid_reset_link: 'errors.invalidResetLink',
  rate_limited: 'errors.rateLimited',
  already_checked_in: 'errors.alreadyCheckedIn',
  already_checked_out: 'errors.alreadyCheckedOut',
};

/** Maps a stable error code to a sentence for the user. Unknown codes get a generic sentence. */
export function friendlyMessage(error: unknown): string {
  if (isApiError(error)) {
    const key = friendly[error.code];
    // Server messages for domain codes (e.g. watchlist_match) are already written for people.
    return key ? t(key) : error.message || t('errors.unknown');
  }
  // A photo that could not be read for upload (src/offline/send.ts): say so, not "something went wrong".
  if (error instanceof Error && error.name === 'PhotoMissingError') return t('errors.photoUnreadable');
  return t('errors.unknown');
}
