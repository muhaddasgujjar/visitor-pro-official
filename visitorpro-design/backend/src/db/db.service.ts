import { AsyncLocalStorage } from 'node:async_hooks';

import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { ENV, type Env } from '../config/env';
import type { Role } from '../common/permissions';
import { err } from '../common/errors';
import * as schema from './schema';

export type Db = NodePgDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** Who is asking, for the row-level security settings of a transaction. */
export type DbScope = { userId?: string | null; orgId?: string | null };

/** The request being served (set by ApiInterceptor). */
export type RequestCtx = {
  userId: string;
  sessionId: string;
  /** Set on org-scoped routes once the membership is checked. */
  orgId: string | null;
  role: Role | null;
  siteId: string | null;
  tx: Tx;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

@Injectable()
export class DbService implements OnModuleDestroy {
  readonly pool: Pool;
  readonly db: Db;
  private readonly als = new AsyncLocalStorage<RequestCtx>();

  constructor(@Inject(ENV) env: Env) {
    this.pool = new Pool({ connectionString: env.DATABASE_URL, max: 20 });
    this.db = drizzle(this.pool, { schema });
  }

  async onModuleDestroy() {
    await this.pool.end();
  }

  /**
   * Runs fn in one transaction whose row-level security settings are this user and organization
   * (SET LOCAL through set_config(..., true)). Nothing outside fn sees the settings.
   */
  async withScope<T>(scope: DbScope, fn: (tx: Tx) => Promise<T>): Promise<T> {
    if (scope.userId && !isUuid(scope.userId)) throw err.unauthorized();
    if (scope.orgId && !isUuid(scope.orgId)) throw err.wrongOrg();
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.user_id', ${scope.userId ?? ''}, true), set_config('app.org_id', ${scope.orgId ?? ''}, true)`);
      return fn(tx);
    });
  }

  /** Switches the organization inside the current transaction (creating an organization). */
  async setOrg(tx: Tx, orgId: string) {
    await tx.execute(sql`select set_config('app.org_id', ${orgId}, true)`);
  }

  runInContext<T>(ctx: RequestCtx, fn: () => T): T {
    return this.als.run(ctx, fn);
  }

  /** The current request's context; only inside a signed-in route. */
  ctx(): RequestCtx {
    const ctx = this.als.getStore();
    if (!ctx) throw new Error('No request context: this code needs a signed-in route');
    return ctx;
  }

  /** The current request's organization context; only inside an org-scoped route. */
  orgCtx(): RequestCtx & { orgId: string; role: Role } {
    const ctx = this.ctx();
    if (!ctx.orgId || !ctx.role) throw new Error('No organization in this request');
    return ctx as RequestCtx & { orgId: string; role: Role };
  }
}
