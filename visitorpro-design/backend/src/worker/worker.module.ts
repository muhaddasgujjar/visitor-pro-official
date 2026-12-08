import { Module, type DynamicModule } from '@nestjs/common';

import { AlertsService } from '../alerts/alerts.service';
import { Push } from '../alerts/push';
import { RedisService } from '../common/redis.service';
import { ENV, type Env } from '../config/env';
import { DbService } from '../db/db.service';
import { TRANSPORT, transportFor } from '../delivery/transport';
import { StorageService } from '../files/storage.service';
import { OutboxWorker } from './outbox.worker';
import { Scheduler } from './scheduler';
import { Sweeps } from './sweeps';
import { WorkerDb } from './worker-db';

/** The background worker (B7): no HTTP, no routes. */
@Module({})
export class WorkerModule {
  static forRoot(env: Env): DynamicModule {
    return {
      module: WorkerModule,
      providers: [
        { provide: ENV, useValue: env },
        { provide: TRANSPORT, useFactory: () => transportFor(env) },
        WorkerDb,
        // AlertsService needs it in its constructor; the worker only calls raise(), in its own transactions.
        DbService,
        RedisService,
        StorageService,
        Push,
        AlertsService,
        OutboxWorker,
        Sweeps,
        Scheduler,
      ],
    };
  }
}
