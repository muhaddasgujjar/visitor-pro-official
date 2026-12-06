import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

import { ENV, type Env } from '../config/env';
import { AppError } from './errors';
import { sha256Hex } from './crypto';

@Injectable()
export class RedisService implements OnModuleDestroy {
  readonly client: Redis;

  constructor(@Inject(ENV) env: Env) {
    this.client = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 2, lazyConnect: false });
  }

  async onModuleDestroy() {
    this.client.disconnect();
  }

  async ping(): Promise<boolean> {
    try {
      return (await this.client.ping()) === 'PONG';
    } catch {
      return false;
    }
  }

  /**
   * Fixed-window rate limit. Throws 429 rate_limited with Retry-After when the window is full.
   * The key is hashed, so usernames and IPs are not stored in Redis in the clear.
   */
  async hit(name: string, parts: string[], limit: number, windowSeconds: number): Promise<void> {
    const key = `rl:${name}:${sha256Hex(parts.join('|'))}`;
    const results = (await this.client.multi().incr(key).expire(key, windowSeconds, 'NX').ttl(key).exec()) ?? [];
    const count = Number(results[0]?.[1] ?? 0);
    const ttl = Number(results[2]?.[1] ?? windowSeconds);
    if (count > limit) {
      throw new AppError(429, 'rate_limited', 'Too many requests; try again later', { 'Retry-After': String(Math.max(ttl, 1)) });
    }
  }
}
