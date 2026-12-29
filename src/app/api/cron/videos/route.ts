import { createHash, timingSafeEqual } from 'node:crypto';
import { refreshVideos } from '@/lib/youtube';
import { serverDb, youTubeKey } from '@/lib/youtube-server';

// The daily refresh of every video's numbers (docs/blocks/videos.md, "The daily refresh"). Vercel calls it once a day
// (vercel.json, "crons") with CRON_SECRET; anyone else is turned away. How it went is in Vercel's logs.

export const maxDuration = 60;

const hash = (s: string) => createHash('sha256').update(s).digest();

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || !timingSafeEqual(hash(req.headers.get('authorization') ?? ''), hash(`Bearer ${secret}`))) return new Response('Not for visitors.', { status: 401 });
  const key = youTubeKey(), db = serverDb();
  if (!key || !db) {
    console.error('Videos refresh: YOUTUBE_API_KEY or SUPABASE_SECRET_KEY is missing.');
    return Response.json({ error: 'A key is missing on the server.' }, { status: 503 });
  }
  try {
    const done = await refreshVideos(db, { key });
    console.log('Videos refresh:', JSON.stringify(done));
    // A failure shows as one on Vercel's list of runs. What did come through is saved.
    return Response.json(done, { status: done.failed.length ? 502 : 200 });
  } catch (e) {
    console.error('Videos refresh failed:', e instanceof Error ? e.message : '');
    return Response.json({ error: 'It didn’t finish. The log says why.' }, { status: 500 });
  }
}
