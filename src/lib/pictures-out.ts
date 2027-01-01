import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import { PICTURES_TAG } from './cache-tags';
import { STATES, type PicturesOut, type PictureState } from './concerns';
import { supabaseConfigured } from './supabase/config';
import { reader } from './supabase/reader';

/** Every picture that's blurred, taken down or swapped, asked of the database now. Null when it can't be told. */
export async function askPicturesOut(): Promise<PicturesOut | null> {
  if (!supabaseConfigured) return [];
  try {
    const { data, error } = await reader().rpc('pictures_out');
    if (error) return null;
    return ((data ?? []) as { ref: string; state: string }[]).filter((r) => STATES.includes(r.state as PictureState)).map((r) => [r.ref, r.state as PictureState]);
  } catch { return null; }
}

/** The same, kept for every copy of our server (docs/database-use.md). A change refreshes it at once (picturesChanged),
 *  or within a minute when whoever made it had left already. */
export async function picturesOut(): Promise<PicturesOut> {
  'use cache: remote';
  cacheTag(PICTURES_TAG);
  const list = await askPicturesOut();
  if (!list) { cacheLife('minutes'); return []; }
  cacheLife({ stale: 30, revalidate: 60, expire: 3600 });
  return list;
}
