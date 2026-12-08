import 'reflect-metadata';

import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import express, { type NextFunction, type Request, type Response } from 'express';
import { Logger } from 'nestjs-pino';

import { AppModule } from './app.module';
import { LiveGateway } from './live/live.gateway';
import type { Env } from './config/env';

/** Builds the API (used by main.ts and the tests). */
export async function createApp(env: Env): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.forRoot(env), { bodyParser: false, bufferLogs: true });
  app.useLogger(app.get(Logger));
  app.set('trust proxy', env.TRUST_PROXY);
  app.disable('x-powered-by');
  app.setGlobalPrefix('v1');
  // Off unless CORS_ORIGINS lists exact origins (the web preview in local development).
  if (env.CORS_ORIGINS.length > 0) {
    app.enableCors({
      origin: env.CORS_ORIGINS,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
      allowedHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key', 'X-Org-Id'],
      exposedHeaders: ['Idempotent-Replay', 'Retry-After', 'X-Request-Id'],
      maxAge: 600,
    });
  }
  app.use(express.json({ limit: '1mb' }));
  // A body that is not JSON (or too large) answers {code, message} like every other error.
  app.use((error: { status?: number; type?: string }, _req: Request, res: Response, next: NextFunction) => {
    if (!error) return next();
    const status = error.status === 413 ? 413 : 400;
    res.status(status).json({ code: 'validation', message: status === 413 ? 'The request body is too large' : 'The request body is not valid JSON' });
  });
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });
  app.enableShutdownHooks();
  // The live WebSocket shares the HTTP server (contract section 13).
  await app.get(LiveGateway).attach(app.getHttpServer());
  return app;
}
