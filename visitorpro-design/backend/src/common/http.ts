import { z } from 'zod';

import { err } from './errors';

/** Parses a body or query with a zod schema; a failure is 400 validation naming the first problem. */
export function parse<S extends z.ZodType>(schema: S, input: unknown): z.infer<S> {
  const result = schema.safeParse(input ?? {});
  if (!result.success) {
    const issue = result.error.issues[0];
    const where = issue?.path.length ? `${issue.path.join('.')}: ` : '';
    throw err.validation(issue ? `${where}${issue.message}` : 'The request is not valid');
  }
  return result.data;
}

export type Page<T> = { items: T[]; nextCursor: string | null };

export const pageQuery = z.object({
  cursor: z.string().max(200).optional(),
  limit: z.unknown().optional(),
});

/** Like the mock: a missing or unreadable limit is 20; anything else is held to 1..100 (the app asks for 200 members). */
export function clampLimit(value: unknown): number {
  const n = Math.trunc(Number(value ?? 20)) || 20;
  return Math.min(Math.max(n, 1), 100);
}

/** Cursors are opaque to clients: base64url of the offset. */
export function pageWindow(query: unknown): { offset: number; limit: number } {
  const q = parse(pageQuery, query);
  let offset = 0;
  if (q.cursor) {
    offset = Number(Buffer.from(q.cursor, 'base64url').toString('utf8'));
    if (!Number.isInteger(offset) || offset < 0) throw err.validation('cursor is not valid');
  }
  return { offset, limit: clampLimit(q.limit) };
}

/** rows: fetched with limit + 1, to know whether another page exists. */
export function toPage<T>(rows: T[], offset: number, limit: number): Page<T> {
  const more = rows.length > limit;
  return {
    items: more ? rows.slice(0, limit) : rows,
    nextCursor: more ? Buffer.from(String(offset + limit), 'utf8').toString('base64url') : null,
  };
}

/** Trimmed text; empty becomes undefined. */
export const text = (max = 200) =>
  z
    .string()
    .max(max)
    .transform((s) => s.trim());

export const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);
export const firstName = (name: string) => name.split(' ')[0] ?? name;
