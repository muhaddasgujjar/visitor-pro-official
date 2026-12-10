/** Stable error codes, the same list as ErrorCode in docs/openapi.yaml and mobile/src/api/schema.ts. */
export const errorCodes = [
  'network',
  'unauthorized',
  'forbidden',
  'not_found',
  'validation',
  'conflict',
  'locked_out',
  'last_admin',
  'idempotency_key_required',
  'wrong_org',
  'username_taken',
  'email_taken',
  'org_name_taken',
  'invalid_code',
  'member_disabled',
  'watchlist_match',
  'consent_required',
  'id_required',
  'photo_required',
  'equipment_photo_required',
  'note_required',
  'visitor_on_site',
  'wrong_password',
  'equipment_open',
  'pass_revoked',
  'emergency_ended',
  'invalid_reset_link',
  'rate_limited',
  'already_checked_in',
  'already_checked_out',
  'account_exists',
  'identity_taken',
  'invalid_google_token',
  'google_email_unverified',
  'google_not_configured',
  'google_unavailable',
  'unknown',
] as const;
export type ErrorCode = (typeof errorCodes)[number];

export type ErrorBody = { code: ErrorCode; message: string };

/** An error the API answers with {code, message}. Thrown anywhere; mapped by ErrorFilter. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    /** Extra response headers, e.g. Retry-After. */
    readonly headers: Record<string, string> = {},
  ) {
    super(message);
    this.name = 'AppError';
  }

  body(): ErrorBody {
    return { code: this.code, message: this.message };
  }
}

export const err = {
  validation: (message: string) => new AppError(400, 'validation', message),
  unauthorized: (message = 'Missing or expired access token') => new AppError(401, 'unauthorized', message),
  forbidden: (message = 'Your role does not allow this action') => new AppError(403, 'forbidden', message),
  wrongOrg: (message = 'You are not a member of this organization') => new AppError(403, 'wrong_org', message),
  memberDisabled: (message = 'An admin turned off your access') => new AppError(403, 'member_disabled', message),
  notFound: (message = 'Not found') => new AppError(404, 'not_found', message),
  conflict: (message: string) => new AppError(409, 'conflict', message),
  of: (status: number, code: ErrorCode, message: string) => new AppError(status, code, message),
};

/** Postgres error helpers (unique violations carry the index name in `constraint`). */
export type PgError = { code?: string; constraint?: string };
export function pgError(e: unknown): PgError {
  // Drizzle wraps driver errors; the pg error is the cause.
  const candidate = (e && typeof e === 'object' && 'cause' in e ? (e as { cause: unknown }).cause : e) as PgError | undefined;
  return candidate && typeof candidate === 'object' ? candidate : {};
}
export const isUniqueViolation = (e: unknown, constraint?: string) =>
  pgError(e).code === '23505' && (!constraint || pgError(e).constraint === constraint);
export const isForeignKeyViolation = (e: unknown) => pgError(e).code === '23503';
