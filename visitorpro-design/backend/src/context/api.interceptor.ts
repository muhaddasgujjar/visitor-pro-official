import { HTTP_CODE_METADATA } from '@nestjs/common/constants';
import { Injectable, type CallHandler, type ExecutionContext, type NestInterceptor, Inject } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { and, eq, sql } from 'drizzle-orm';
import type { Request } from 'express';
import { lastValueFrom, of, type Observable } from 'rxjs';

import { TokensService } from '../auth/tokens.service';
import { ENV, type Env } from '../config/env';
import { sha256Hex } from '../common/crypto';
import { ORG_SCOPED, PUBLIC, RATE_LIMIT, REQUIRES, type RateLimitSpec } from '../common/decorators';
import { AppError, err } from '../common/errors';
import { can, isRole, type Action } from '../common/permissions';
import { RedisService } from '../common/redis.service';
import { DbService, isUuid, type RequestCtx } from '../db/db.service';
import { memberships } from '../db/schema';
import { IdempotencyService, type StoredAnswer } from './idempotency.service';

/** Thrown to send a stored answer again (ErrorFilter writes it with Idempotent-Replay: true). */
export class ReplayAnswer {
  constructor(readonly answer: StoredAnswer) {}
}

const READS = new Set(['GET', 'HEAD', 'OPTIONS']);

export type ApiRequest = Request & { ctx?: RequestCtx; log?: { setBindings: (b: Record<string, unknown>) => void } };

/**
 * Every route passes through here, in this order:
 * 1. rate limit (routes marked @RateLimit);
 * 2. Idempotency-Key required on writes;
 * 3. signed-in routes: the bearer token, then one transaction with app.user_id (and app.org_id) set:
 *    the session is live, the membership is active, the role allows the action, a stored answer is
 *    replayed, and only then the handler runs, inside the same transaction;
 * 4. the answer is stored under the idempotency key: a success in the same transaction as the write,
 *    an error the handler raised in a transaction of its own (the write rolled back).
 * Errors from steps 1 to 3 are not stored, so a retry after a token refresh can reuse the key.
 */
@Injectable()
export class ApiInterceptor implements NestInterceptor {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(DbService) private readonly db: DbService,
    @Inject(TokensService) private readonly tokens: TokensService,
    @Inject(IdempotencyService) private readonly idempotency: IdempotencyService,
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const targets = [context.getHandler(), context.getClass()];
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC, targets) ?? false;
    const action = this.reflector.getAllAndOverride<Action | undefined>(REQUIRES, targets);
    const orgScoped = !!action || (this.reflector.getAllAndOverride<boolean>(ORG_SCOPED, targets) ?? false);
    const rateLimit = this.reflector.getAllAndOverride<RateLimitSpec | undefined>(RATE_LIMIT, targets);
    const req = context.switchToHttp().getRequest<ApiRequest>();
    const status = this.reflector.get<number | undefined>(HTTP_CODE_METADATA, context.getHandler()) ?? (req.method === 'POST' ? 201 : 200);
    const run = () => lastValueFrom(next.handle(), { defaultValue: undefined });

    const limited = rateLimit && this.env.RATE_LIMITS === 'on' ? rateLimit : null;
    if (limited && !limited.perUser) await this.redis.hit(limited.name, [req.ip ?? '', limited.key?.(req) ?? ''], limited.limit, limited.windowSeconds);

    const key = READS.has(req.method) ? null : this.idempotencyKey(req);
    const requestHash = key ? sha256Hex(`${req.method} ${req.originalUrl}\n${JSON.stringify(req.body ?? null)}`) : '';

    if (isPublic) {
      const scope = `public:${req.method} ${req.route?.path ?? req.path}`;
      if (key) {
        const stored = await this.idempotency.getPublic(scope, key);
        if (stored) throw this.replay(stored, requestHash);
      }
      try {
        const body = await run();
        if (key) await this.idempotency.putPublic(scope, key, requestHash, status, body);
        return of(body);
      } catch (e) {
        if (key && e instanceof AppError && e.status < 500) await this.idempotency.putPublic(scope, key, requestHash, e.status, e.body());
        throw e;
      }
    }

    const claims = await this.tokens.verifyAccess(req.headers.authorization);
    if (limited?.perUser) await this.redis.hit(limited.name, [`user:${claims.userId}`], limited.limit, limited.windowSeconds);
    // The request log line carries the opaque ids, never names or emails.
    req.log?.setBindings({ userId: claims.userId, ...(orgScoped ? { orgId: req.header('x-org-id') } : {}) });
    const orgId = orgScoped ? req.header('x-org-id') : null;
    if (orgScoped && !isUuid(orgId)) throw err.wrongOrg();

    let inHandler = false;
    try {
      const body = await this.db.withScope({ userId: claims.userId, orgId }, async (tx) => {
        const { rows } = await tx.execute<{ state: string | null }>(sql`select account.session_state(${claims.sessionId}::uuid) as state`);
        if (rows[0]?.state) throw err.unauthorized('Your session has ended; sign in again');

        const ctx: RequestCtx = { userId: claims.userId, sessionId: claims.sessionId, orgId: null, role: null, siteId: null, tx };
        if (orgScoped && orgId) {
          const [m] = await tx
            .select({ role: memberships.role, siteId: memberships.siteId, active: memberships.active })
            .from(memberships)
            .where(and(eq(memberships.orgId, orgId), eq(memberships.userId, claims.userId)));
          if (!m || !isRole(m.role)) throw err.wrongOrg();
          if (!m.active) throw err.memberDisabled('Your access to this organization was turned off by an admin');
          if (action && !can(m.role, action)) throw err.forbidden();
          Object.assign(ctx, { orgId, role: m.role, siteId: m.siteId });
        }

        if (key) {
          const stored = await this.idempotency.getForUser(tx, claims.userId, key);
          if (stored) throw this.replay(stored, requestHash);
        }

        req.ctx = ctx;
        inHandler = true;
        const result = await this.db.runInContext(ctx, run);
        if (key) await this.idempotency.putForUser(tx, claims.userId, key, requestHash, status, result);
        return result;
      });
      return of(body);
    } catch (e) {
      if (inHandler && key && e instanceof AppError && e.status < 500) {
        await this.db.withScope({ userId: claims.userId }, (tx) =>
          this.idempotency.putForUser(tx, claims.userId, key, requestHash, e.status, e.body()),
        );
      }
      throw e;
    }
  }

  private idempotencyKey(req: Request): string {
    const key = req.header('idempotency-key')?.trim();
    if (!key) throw err.of(400, 'idempotency_key_required', 'Writes need an Idempotency-Key header');
    if (key.length < 8 || key.length > 128) throw err.validation('Idempotency-Key must be 8 to 128 characters');
    return key;
  }

  private replay(stored: StoredAnswer, requestHash: string): ReplayAnswer | AppError {
    if (stored.requestHash !== requestHash) return err.conflict('This Idempotency-Key was used for a different request');
    return new ReplayAnswer(stored);
  }
}
