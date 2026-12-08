/**
 * The reason without the query: a failed statement's message lists its parameters (numbers,
 * addresses), so only the database's own message is kept.
 */
export function safeError(e: unknown): string {
  const cause = (e as { cause?: unknown })?.cause;
  if (cause instanceof Error) return cause.message.slice(0, 200);
  if (e instanceof Error && !e.message.startsWith('Failed query')) return e.message.slice(0, 200);
  return 'failed';
}
