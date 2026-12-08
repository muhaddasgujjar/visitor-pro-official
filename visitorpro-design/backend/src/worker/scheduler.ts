import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Queue, Worker, type ConnectionOptions, type Job } from 'bullmq';

import { ENV, type Env } from '../config/env';
import { OutboxWorker } from './outbox.worker';
import { Sweeps } from './sweeps';

export const QUEUE = 'visitorpro-jobs';

/** BullMQ's own connections (it needs maxRetriesPerRequest: null for its blocking reads). */
export function redisOptions(url: string): ConnectionOptions {
  const u = new URL(url);
  return {
    host: u.hostname,
    port: Number(u.port || 6379),
    db: Number(u.pathname.slice(1) || 0),
    username: u.username ? decodeURIComponent(u.username) : undefined,
    password: u.password ? decodeURIComponent(u.password) : undefined,
    tls: u.protocol === 'rediss:' ? {} : undefined,
    maxRetriesPerRequest: null,
  };
}

/** The repeating jobs. BullMQ keeps one schedule per id however many workers start. */
export function schedules(tz: string) {
  return [
    { id: 'outbox', repeat: { every: 2_000 } },
    { id: 'alerts', repeat: { every: 60_000 } },
    { id: 'reports', repeat: { every: 3_600_000 } },
    { id: 'retention', repeat: { pattern: '0 2 * * *', tz } },
  ] as const;
}

/**
 * Runs the worker's jobs on BullMQ (Redis): the outbox every two seconds, alert sweeps every minute,
 * report clean-up hourly and ID image retention nightly at 02:00 on APP_TIMEZONE. One job at a time
 * per worker process; with several processes each job still runs once per tick.
 */
@Injectable()
export class Scheduler implements OnModuleDestroy {
  private readonly log = new Logger('Scheduler');
  private queue: Queue | null = null;
  private worker: Worker | null = null;

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(OutboxWorker) private readonly outbox: OutboxWorker,
    @Inject(Sweeps) private readonly sweeps: Sweeps,
  ) {}

  async start() {
    const connection = redisOptions(this.env.REDIS_URL);
    this.queue = new Queue(QUEUE, { connection });
    for (const s of schedules(this.env.APP_TIMEZONE)) {
      await this.queue.upsertJobScheduler(s.id, s.repeat, { name: s.id, opts: { removeOnComplete: true, removeOnFail: 100 } });
    }
    this.worker = new Worker(QUEUE, (job) => this.run(job), { connection, concurrency: 1 });
    this.worker.on('failed', (job, e) => this.log.error(`Job ${job?.name ?? '?'} failed: ${e.message}`));
    this.log.log('Worker started');
  }

  async run(job: Pick<Job, 'name'>): Promise<number> {
    switch (job.name) {
      case 'outbox': {
        // Keep going while there is more, so a burst does not wait for the next tick.
        let total = 0;
        for (let n = await this.outbox.drain(); n > 0; n = await this.outbox.drain()) total += n;
        return total;
      }
      case 'alerts':
        return this.sweeps.alertsSweep();
      case 'reports':
        return this.sweeps.reportsSweep();
      case 'retention':
        return this.sweeps.retentionSweep();
      default:
        return 0;
    }
  }

  async onModuleDestroy() {
    await this.worker?.close();
    await this.queue?.close();
  }
}
