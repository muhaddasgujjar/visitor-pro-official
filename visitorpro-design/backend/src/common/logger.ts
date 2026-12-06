import type { IncomingMessage, ServerResponse } from 'node:http';

import type { Params } from 'nestjs-pino';

/**
 * Personal data never reaches the logs (CLAUDE.md rule 3, PRD section 9). Request and response bodies
 * are not logged at all; headers are reduced to a safe few; free text is scrubbed of emails, phone
 * numbers, ID numbers and tokens.
 */
const PATTERNS: [RegExp, string][] = [
  [/token=[\w.-]+/gi, 'token=[redacted]'],
  [/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '[jwt]'],
  [/\b(?:rt|reset)_[\w-]{16,}/g, '[token]'],
  [/[^\s@"'<>]+@[^\s@"'<>]+\.[^\s@"'<>]+/g, '[email]'],
  [/\b\d{5}-?\d{7}-?\d\b/g, '[id]'],
  [/\+?\d[\d\s-]{8,}\d/g, '[phone]'],
];

export function scrub(text: string): string {
  return PATTERNS.reduce((out, [re, rep]) => out.replace(re, rep), text);
}

function scrubValue(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return scrub(value);
  if (depth > 4 || !value || typeof value !== 'object') return value;
  if (value instanceof Error) return { type: value.name, message: scrub(value.message), stack: value.stack ? scrub(value.stack) : undefined };
  if (Array.isArray(value)) return value.map((v) => scrubValue(v, depth + 1));
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, scrubValue(v, depth + 1)]));
}

type Req = IncomingMessage & { id?: unknown; route?: { path?: string } };

export function pinoParams(level: string): Params {
  return {
    pinoHttp: {
      level,
      genReqId: (req, res) => {
        const id = crypto.randomUUID();
        res.setHeader('X-Request-Id', id);
        return id;
      },
      // Only what is needed to follow a request: no headers, no query strings, no bodies.
      serializers: {
        req: (r: IncomingMessage) => {
          const req = r as Req;
          return { id: req.id, method: req.method, route: req.route?.path ?? (req.url ?? '').split('?')[0] };
        },
        // pino-http hands over a wrapped response; the real one is .raw.
        res: (res: ServerResponse & { raw?: ServerResponse }) => ({ statusCode: res.raw?.statusCode ?? res.statusCode }),
        err: (e: unknown) => scrubValue(e),
      },
      redact: { paths: ['req.headers', 'req.body', 'res.headers', 'body', 'password', '*.password', 'token', '*.token'], remove: true },
      hooks: {
        // Scrub every argument of every log call, whatever the caller passes.
        logMethod(args, method) {
          return method.apply(this, args.map((a) => scrubValue(a)) as Parameters<typeof method>);
        },
      },
      autoLogging: { ignore: (req) => (req.url ?? '').startsWith('/v1/health') },
    },
  };
}
