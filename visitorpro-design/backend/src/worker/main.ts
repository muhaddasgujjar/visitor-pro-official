import 'reflect-metadata';

import { NestFactory } from '@nestjs/core';
import type { LogLevel } from '@nestjs/common';

import { loadEnv, type Env } from '../config/env';
import { Scheduler } from './scheduler';
import { WorkerModule } from './worker.module';

const LEVELS: Record<Env['LOG_LEVEL'], LogLevel[] | false> = {
  silent: false,
  fatal: ['fatal'],
  error: ['fatal', 'error'],
  warn: ['fatal', 'error', 'warn'],
  info: ['fatal', 'error', 'warn', 'log'],
  debug: ['fatal', 'error', 'warn', 'log', 'debug'],
  trace: ['fatal', 'error', 'warn', 'log', 'debug', 'verbose'],
};

/** The background worker: npm run worker (dist/src/worker/main.js in production). */
async function main() {
  const env = loadEnv();
  const app = await NestFactory.createApplicationContext(WorkerModule.forRoot(env), { logger: LEVELS[env.LOG_LEVEL] });
  app.enableShutdownHooks();
  await app.get(Scheduler).start();
}

main().catch((e: unknown) => {
  process.stderr.write(`${e instanceof Error ? e.message : String(e)}\n`);
  process.exit(1);
});
