'use client';

import { useEffect, useState } from 'react';
import { browserClient } from '@/lib/supabase/browser';
import { readDetails } from '@/lib/video-details';
import type { LookedUp, VideoDetails } from '@/lib/videos';

// What the village has saved about the videos in a chat's posts (Build 65). A chat full of videos asks once: every card
// drawn in the same moment goes into one question, and an answer is kept while the page lives (docs/database-use.md).

/** A video's details, or null when it can't be shown (private, deleted, or never saved). */
const known = new Map<string, Promise<VideoDetails | null>>();
let wanted: { ids: Set<string>; answer: Promise<Map<string, VideoDetails | null>> } | null = null;

function ask(id: string): Promise<VideoDetails | null> {
  const had = known.get(id);
  if (had) return had;
  if (!wanted) {
    const ids = new Set<string>();
    const batch = { ids, answer: new Promise<Map<string, VideoDetails | null>>((done) => setTimeout(async () => {
      wanted = null;
      const db = browserClient(), out = new Map<string, VideoDetails | null>();
      const { by, error } = db ? await readDetails(db, [...ids]).catch(() => ({ by: new Map(), error: { message: 'offline' } })) : { by: new Map(), error: { message: 'offline' } };
      for (const one of ids) {
        const v = by.get(one);
        out.set(one, v?.ok ? v : null);
        // One the database couldn't be asked about is asked again next time.
        if (error && !v) known.delete(one);
      }
      done(out);
    }, 0)) };
    wanted = batch;
  }
  const mine = wanted;
  mine.ids.add(id);
  const answer = mine.answer.then((all) => all.get(id) ?? null);
  known.set(id, answer);
  return answer;
}

/** What a pasted link's lookup answered (the reply box), so its card in the sent message needs no question. */
export function knowVideo(id: string, info: VideoDetails | null) { known.set(id, Promise.resolve(info)); }

/** Undefined while it's being read. */
export function useVideoDetails(id: string): VideoDetails | null | undefined {
  const [got, setGot] = useState<{ id: string; info: VideoDetails | null } | null>(null);
  useEffect(() => {
    let live = true;
    ask(id).then((info) => { if (live) setGot({ id, info }); });
    return () => { live = false; };
  }, [id]);
  return got?.id === id ? got.info : undefined;
}

/** Asks about a pasted link (/api/videos/lookup): the village's saved answer, or YouTube's, saved as it's given. */
export async function lookUpVideo(id: string): Promise<VideoDetails | string> {
  try {
    const r = await fetch('/api/videos/lookup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }) });
    const got = await r.json() as LookedUp;
    if ('signIn' in got) return 'Sign in to add a video.';
    if ('error' in got) return got.error;
    if (!got.ok) return got.reason === 'blocked' ? 'That video only plays on YouTube, so it stays a link.' : 'That video is private or gone, so it stays a link.';
    knowVideo(id, got);
    return got;
  } catch { return 'Couldn’t check that video just now, so it stays a link.'; }
}
