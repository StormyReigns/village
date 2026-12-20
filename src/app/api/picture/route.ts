import type { NextRequest } from 'next/server';
import { passThroughHeaders, passThroughType } from '@/lib/picture-proxy';

// A picture from another site, passed through our own address so "Copy as image" can draw it
// (docs/blocks/discord.md). The browser can only put a picture from elsewhere into an image when
// that site allows it; most of ours do (our storage, YouTube), and this covers the ones that don't.
// Only these hosts, only https, only plain picture formats (never SVG, which can run script on our
// address: src/lib/picture-proxy.ts), at most 8 MB, with a short wait. Kept a day.

const HOSTS = ['i.ytimg.com', 'img.youtube.com', 'yt3.ggpht.com', 'cdn.discordapp.com', 'media.discordapp.net', 'lh3.googleusercontent.com'];
const ours = () => { try { return process.env.NEXT_PUBLIC_SUPABASE_URL ? [new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host] : []; } catch { return []; } };

export async function GET(req: NextRequest) {
  let url: URL;
  try { url = new URL(req.nextUrl.searchParams.get('u') ?? ''); } catch { return new Response('Not a picture address', { status: 400 }); }
  if (url.protocol !== 'https:' || ![...HOSTS, ...ours()].includes(url.host)) return new Response('Not a picture we pass through', { status: 400 });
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
