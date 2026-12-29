import { isVideoId, type LookedUp } from '@/lib/videos';
import { readDetails } from '@/lib/video-details';
import { askYouTube, saveYouTube } from '@/lib/youtube';
import { serverDb, youTubeKey } from '@/lib/youtube-server';
import { serverClient } from '@/lib/supabase/server';

// A pasted link in "Add a video": who made it, and everything else on its card. What the village already saved is the
// answer; only a new one is asked of YouTube, for someone signed in, 30 an hour (youtube_lookup in the database). A video
// that can be watched is saved here, before it's added, so the title and numbers never pass through the browser.

const say = (body: LookedUp, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

export async function POST(req: Request) {
  const { id } = ((await req.json().catch(() => null)) ?? {}) as { id?: unknown };
  if (typeof id !== 'string' || !isVideoId(id)) return say({ ok: false, reason: 'gone' }, 400);
  const me = await serverClient();
  if (!me) return say({ error: 'Couldn’t reach the village. Try again in a moment.' }, 503);

  const saved = await readDetails(me, [id]);
  const had = saved.by.get(id);
  if (had?.ok) return say(had);

  const { error } = await me.rpc('youtube_lookup');
  if (error) return error.code === 'P0001' ? say({ error: error.message }, 429) : say({ signIn: true });
  const key = youTubeKey(), db = serverDb();
  if (!key || !db) {
    console.error('Videos: YOUTUBE_API_KEY or SUPABASE_SECRET_KEY is missing on this server.');
    return say({ error: 'Adding videos isn’t working right now. We’re on it.' }, 503);
  }
  const got = await askYouTube([id], { key });
  const video = got.videos.find((v) => v.youtube_id === id);
  if (!video) {
    console.error('Videos: a lookup failed.', got.failed.join('; '));
    return say({ error: 'Couldn’t reach YouTube. Try again in a moment.' }, 502);
  }
  // A link to a private or deleted video leaves nothing behind.
  if (video.state !== 'ok') return say({ ok: false, reason: video.state });
  try {
    await saveYouTube(db, got);
  } catch (e) {
    console.error('Videos: a lookup wasn’t saved.', e instanceof Error ? e.message : '');
    return say({ error: 'Couldn’t save that just now. Try again in a moment.' }, 503);
  }
  const now = (await readDetails(me, [id])).by.get(id);
  return now ? say(now) : say({ error: 'Couldn’t save that just now. Try again in a moment.' }, 503);
}
