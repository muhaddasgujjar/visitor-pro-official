import { Catch, HttpException, Logger, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import type { Response } from 'express';

import { AppError, type ErrorBody, type ErrorCode } from '../common/errors';
import { ReplayAnswer } from './api.interceptor';

const BY_STATUS: Record<number, ErrorCode> = {
  400: 'validation',
  401: 'unauthorized',
  403: 'forbidden',
  404: 'not_found',
  405: 'not_found',
  409: 'conflict',
  413: 'validation',
  415: 'validation',
  429: 'rate_limited',
};

/** Every error leaves as {code, message} (contract section 3); stored answers are replayed as they were. */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('ErrorFilter');

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();

    if (exception instanceof ReplayAnswer) {
      const { status, body } = exception.answer;
      res.status(status).setHeader('Idempotent-Replay', 'true');
      if (body === undefined || status === 204) res.end();
      else res.json(body);
      return;
    }

    let status = 500;
    let body: ErrorBody = { code: 'unknown', message: 'Something went wrong' };
    if (exception instanceof AppError) {
      status = exception.status;
      body = exception.body();
      for (const [k, v] of Object.entries(exception.headers)) res.setHeader(k, v);
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const code = BY_STATUS[status] ?? (status >= 500 ? 'unknown' : 'validation');
      body = { code, message: status === 404 ? 'Not found' : exception.message };
    }
    if (status >= 500) this.logger.error(exception instanceof Error ? exception : String(exception));
    res.status(status).json(body);
  }
}
