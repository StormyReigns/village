// Asks YouTube about every video in the app and saves what it says: the daily job, run once by hand (docs/blocks/videos.md,
// "What YouTube says"). For the first fill, or after the job has been off a while. On the live database only when Matt asks:
//   node --env-file=.env.live scripts/fill-videos.mjs [--look]      --look: asks YouTube, saves nothing
import { createClient } from '@supabase/supabase-js';
import { onlyLocal } from './local/only-local.mjs';
import { askYouTube, refreshVideos } from '../src/lib/youtube.ts';

const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SECRET_KEY: secret, YOUTUBE_API_KEY: key } = process.env;
if (!url || !secret || !key) { console.error('Needs NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY and YOUTUBE_API_KEY (.env.live).'); process.exit(1); }
onlyLocal(url, 'Filling the videos in');
const db = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
if (process.argv.includes('--look')) {
  const { data, error } = await db.rpc('videos_to_refresh');
  if (error) throw new Error(error.message);
  const got = await askYouTube(data, { key });
  const of = new Map(got.channels.map((c) => [c.id, c]));
  for (const v of got.videos) console.log(v.state.padEnd(8), v.youtube_id, v.state === 'ok' ? `${of.get(v.channel_id)?.name} · ${v.title} · ${v.views} views · ${v.likes ?? 'no'} likes · ${v.seconds} s · ${of.get(v.channel_id)?.subscribers ?? 'hidden'} subscribers` : '');
  console.log(`${data.length} videos, ${got.requests} requests, nothing saved.`, got.failed.join('; '));
} else console.log(JSON.stringify(await refreshVideos(db, { key }), null, 1));
