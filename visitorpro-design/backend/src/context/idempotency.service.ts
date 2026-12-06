import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';

import { ENV, type Env } from '../config/env';
import { decrypt, deriveKey, encrypt } from '../common/crypto';
import { DbService, type Tx } from '../db/db.service';

export type StoredAnswer = { requestHash: string; status: number; body: unknown };

/**
 * Stored answers for Idempotency-Key (contract section 4). Bodies are encrypted: they can hold
 * personal data and, for sign-in routes, tokens. Signed-in keys are scoped to the user and reached
 * under row-level security; signed-out keys only through account.idem_*_public.
 */
@Injectable()
export class IdempotencyService {
  private readonly key: Buffer;

  constructor(
    @Inject(ENV) env: Env,
    @Inject(DbService) private readonly db: DbService,
  ) {
    this.key = deriveKey(env.MASTER_KEY, 'idempotency');
  }

  private seal(scope: string, key: string, body: unknown): Buffer | null {
    return body === undefined ? null : encrypt(this.key, Buffer.from(JSON.stringify(body)), `${scope}:${key}`);
  }

  private open(scope: string, key: string, blob: Buffer | null): unknown {
    return blob ? JSON.parse(decrypt(this.key, blob, `${scope}:${key}`).toString('utf8')) : undefined;
  }

  async getForUser(tx: Tx, userId: string, key: string): Promise<StoredAnswer | null> {
    const { rows } = await tx.execute<{ request_hash: string; status: number; body: Buffer | null }>(
      sql`select request_hash, status, body from account.idempotency_keys where scope = ${userId} and key = ${key}`,
    );
    const row = rows[0];
    return row ? { requestHash: row.request_hash, status: row.status, body: this.open(userId, key, row.body) } : null;
  }

  async putForUser(tx: Tx, userId: string, key: string, requestHash: string, status: number, body: unknown) {
    await tx.execute(
      sql`insert into account.idempotency_keys (scope, key, request_hash, status, body)
          values (${userId}, ${key}, ${requestHash}, ${status}, ${this.seal(userId, key, body)})
          on conflict do nothing`,
    );
  }

  async getPublic(scope: string, key: string): Promise<StoredAnswer | null> {
    const { rows } = await this.db.pool.query<{ request_hash: string; status: number; body: Buffer | null }>(
      'select * from account.idem_get_public($1, $2)',
      [scope, key],
    );
    const row = rows[0];
    return row ? { requestHash: row.request_hash, status: row.status, body: this.open(scope, key, row.body) } : null;
  }

  async putPublic(scope: string, key: string, requestHash: string, status: number, body: unknown) {
    await this.db.pool.query('select account.idem_put_public($1, $2, $3, $4, $5)', [scope, key, requestHash, status, this.seal(scope, key, body)]);
  }
}
