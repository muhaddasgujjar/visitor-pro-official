import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { ENV, type Env } from '../config/env';
import { isUuid, type Db, type Tx } from '../db/db.service';
import * as schema from '../db/schema';

/**
 * The worker's connection (role vp_worker). Two kinds of transaction:
 * - asWorker: the worker's own rights only: the outbox and the worker.* functions;
 * - inOrg: SET LOCAL ROLE vp_app with app.org_id set, so tenant work runs under the same row-level
 *   security as an API request of that organization, and sees nothing of any other.
 */
@Injectable()
export class WorkerDb implements OnModuleDestroy {
  readonly pool: Pool;
  readonly db: Db;

  constructor(@Inject(ENV) env: Env) {
    if (!env.DATABASE_WORKER_URL) throw new Error('Set DATABASE_WORKER_URL to run the worker');
    this.pool = new Pool({ connectionString: env.DATABASE_WORKER_URL, max: 5 });
    this.db = drizzle(this.pool, { schema });
  }

  async onModuleDestroy() {
    await this.pool.end();
  }

  asWorker<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.db.transaction(fn);
  }

  inOrg<T>(orgId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
    if (!isUuid(orgId)) throw new Error('Not an organization id');
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`set local role vp_app`);
      await tx.execute(sql`select set_config('app.user_id', '', true), set_config('app.org_id', ${orgId}, true)`);
      return fn(tx);
    });
  }

  async orgIds(): Promise<string[]> {
    const { rows } = await this.pool.query<{ id: string }>('select id from worker.org_ids() as id');
    return rows.map((r) => r.id);
  }
}
