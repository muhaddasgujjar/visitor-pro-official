import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { Controller, Get, Res, Inject } from '@nestjs/common';
import type { Response } from 'express';
import { parse as parseYaml } from 'yaml';

import { Public } from '../common/decorators';
import { RedisService } from '../common/redis.service';
import { DbService } from '../db/db.service';

/** docs/openapi.yaml, next to backend/ in the repository; OPENAPI_PATH in the container. */
export function openapiPath(): string {
  if (process.env.OPENAPI_PATH) return process.env.OPENAPI_PATH;
  for (let dir = __dirname; dir !== dirname(dir); dir = dirname(dir)) {
    const candidate = join(dir, 'docs', 'openapi.yaml');
    if (existsSync(candidate)) return candidate;
  }
  throw new Error('docs/openapi.yaml not found; set OPENAPI_PATH');
}

let cached: unknown;
export function openapiDocument(): unknown {
  cached ??= parseYaml(readFileSync(openapiPath(), 'utf8'));
  return cached;
}

@Controller()
export class HealthController {
  constructor(
    @Inject(DbService) private readonly db: DbService,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {}

  @Public()
  @Get('health')
  async health(@Res() res: Response) {
    const db = await this.db.pool
      .query('select 1')
      .then(() => 'up' as const)
      .catch(() => 'down' as const);
    const redis = (await this.redis.ping()) ? ('up' as const) : ('down' as const);
    const ok = db === 'up' && redis === 'up';
    // Written here, not returned: Nest would otherwise send 200 whatever the state.
    res.status(ok ? 200 : 503).json({ status: ok ? 'ok' : 'degraded', db, redis });
  }

  @Public()
  @Get('openapi.json')
  openapi() {
    return openapiDocument();
  }
}
