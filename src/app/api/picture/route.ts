import type { NextRequest } from 'next/server';
import { passThroughHeaders, passThroughType, passThroughUrl } from '@/lib/picture-proxy';

// A picture from another site, passed through our own address so "Copy as image" can draw it
// (docs/blocks/discord.md). The browser can only put a picture from elsewhere into an image when
// that site allows it; most of ours do (our storage, YouTube), and this covers the ones that don't.
// Only a few hosts and our storage's public pictures, only https, only plain picture formats (never SVG, which can run
// script on our address), all in src/lib/picture-proxy.ts; at most 8 MB, with a short wait. Kept a day.

export async function GET(req: NextRequest) {
  const url = passThroughUrl(req.nextUrl.searchParams.get('u'), process.env.NEXT_PUBLIC_SUPABASE_URL);
  if (!url) return new Response('Not a picture we pass through', { status: 400 });
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000), redirect: 'error' });
    const type = passThroughType(res.headers.get('content-type'));
    if (!res.ok || !type) return new Response('No picture there', { status: 502 });
    if (Number(res.headers.get('content-length') ?? 0) > 8_000_000) return new Response('Picture too large', { status: 502 });
    const body = await res.arrayBuffer();
    if (body.byteLength > 8_000_000) return new Response('Picture too large', { status: 502 });
    return new Response(body, { headers: passThroughHeaders(type) });
  } catch {
    return new Response('Couldn’t reach it', { status: 502 });
  }
}
