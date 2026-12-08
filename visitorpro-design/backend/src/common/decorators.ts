import { SetMetadata } from '@nestjs/common';
import type { Request } from 'express';

import type { Action } from './permissions';

export const PUBLIC = 'vp:public';
export const ORG_SCOPED = 'vp:orgScoped';
export const REQUIRES = 'vp:requires';
export const RATE_LIMIT = 'vp:rateLimit';

/**
 * No bearer token. Signed-out routes get no request transaction: they reach the database only
 * through the narrow SECURITY DEFINER functions, each in its own transaction, so a failed-login
 * count or a token-family revocation is kept even when the answer is an error.
 */
export const Public = () => SetMetadata(PUBLIC, true);

/** Needs X-Org-Id: the caller's active membership is checked and app.org_id is set. */
export const OrgScoped = () => SetMetadata(ORG_SCOPED, true);

/** Org-scoped and the caller's role must allow the action (full or own) in the permission map. */
export const Requires = (action: Action) => SetMetadata(REQUIRES, action);

export type RateLimitSpec = {
  name: string;
  limit: number;
  windowSeconds: number;
  /** Extra part of the key besides the client IP, e.g. the username tried. */
  key?: (req: Request) => string;
  /**
   * Signed-in routes: counted per account (after the token is checked) instead of per IP, so a gate
   * behind one NAT is not limited as one, and one account cannot spread guesses over addresses.
   */
  perUser?: boolean;
};
export const RateLimit = (spec: RateLimitSpec) => SetMetadata(RATE_LIMIT, spec);

/**
 * Limits on signed-in routes that read the most sensitive data (B8, PRD section 9 abuse cases):
 * - one-time codes are six digits, so lookups by code are counted per account;
 * - full ID numbers (visitors and drivers share one count): a member copying IDs one by one is stopped
 *   and every reveal is in the audit log.
 */
export const CODE_LOOKUP_LIMIT: RateLimitSpec = { name: 'code-lookup', limit: 60, windowSeconds: 600, perUser: true };
export const ID_REVEAL_LIMIT: RateLimitSpec = { name: 'id-reveal', limit: 30, windowSeconds: 3600, perUser: true };
