import { notFound } from 'next/navigation';

export const dynamic = 'force-static';

/** The key that proves to IndexNow (Bing and others) that a notice comes from this site. Public by design. */
export function GET() {
  const key = process.env.INDEXNOW_KEY;
  if (!key) notFound();
  return new Response(key, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
