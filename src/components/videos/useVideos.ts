'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { browserClient } from '@/lib/supabase/browser';
import { readDetails } from '@/lib/video-details';
import type { RelatedAsk } from '@/lib/related-videos';
import { againText, cleanOwn, withRelated, type LookedUp, type VideoDetails, type VideoLink } from '@/lib/videos';

// The videos on one entry (docs/blocks/videos.md): loading them with their totals and your
// votes, adding, voting, reporting and taking down. Row-level security in the database decides
// what's allowed (20261108180000_videos.sql); this file only asks.

export interface LiveVideo {
  id: string;
  gameId: string;
  youtubeId: string;
  start: number;
  addedBy: string | null;
  createdAt: string;
  helped: number;
  notHelped: number;
  /** 0 to 1000, worked out once a day in the database (score_videos), never here. */
  score: number;
  /** Its place among the ones that come first here; null for all others. */
  pinned: number | null;
  /** On a guide, a related video: the entry or Block it's on. */
  from?: string;
  /** Its card, as YouTube describes it (saved, never asked while showing it). */
  info: VideoDetails;
  /** Your vote: 1 helped, -1 didn't help, 0 none. */
  mine: -1 | 0 | 1;
}

type Row = Record<string, unknown>;

/** Database errors in words a player can act on. */
export function videoError(message: string, hint?: string | null): string {
  // A daily limit (staff set how many, docs/staff.md, "Settings"): when they can add again, in their own time.
  const daily = /(New accounts can add|Slow down a little:) \d+ videos? a day( at most)?\.?/i.exec(message);
  if (daily) return `${daily[0].replace(/\.$/, '')}. ${againText(hint)}`;
  if (/slow down/i.test(message)) return message.replace(/^.*?(Slow down)/i, '$1');
  if (/duplicate key|unique/i.test(message)) return 'That video is already on this entry.';
  if (/row-level security|permission/i.test(message)) return "That wasn't allowed. Try signing in again.";
  if (/fetch|network/i.test(message)) return "Couldn't reach the village. Check your connection and try again.";
  return message;
}

/** Before the Videos SQL is run there's no table: the app shows nothing about videos. */
const missing = (e: { message?: string; code?: string } | null) =>
  Boolean(e && (e.code === '42P01' || e.code === 'PGRST205' || e.code === 'PGRST202' || /videos|video_tallies|youtube_|schema cache|does not exist/i.test(e.message ?? '')));

const COLUMNS = 'id, game_id, youtube_id, start_seconds, added_by, created_at, score, pinned';
/** The most related videos a guide shows. */
const MAX_RELATED = 24;
const one = (x: unknown) => (Array.isArray(x) ? x[0] : x) as Row | null | undefined;

/** Videos on the entries and Blocks a guide links to, best first, each once. A guide shows its own without them if this fails. */
async function readRelated(db: NonNullable<ReturnType<typeof browserClient>>, ask: RelatedAsk): Promise<Row[]> {
  const live = (columns: string) => db.from('videos').select(columns).eq('game_id', ask.game).eq('status', 'live');
  const [onEntries, onBlocks] = await Promise.all([
    ask.entries.length ? live(`${COLUMNS}, card:cards!inner(slug, block_key, block:game_blocks(page_key))`).in('card.slug', [...new Set(ask.entries.map((e) => e.slug))]).order('score', { ascending: false }).limit(100) : null,
    ask.blocks.length ? live(`${COLUMNS}, block_key`).in('block_key', ask.blocks.map((b) => b.key)).order('score', { ascending: false }).limit(100) : null,
  ]);
  // The same short name can be on two Pages: only the one linked to.
  const entries = ((onEntries?.data ?? []) as unknown as Row[]).flatMap((r) => {
    const card = one(r.card), page = one(card?.block)?.page_key;
    const e = ask.entries.find((x) => x.slug === card?.slug && (x.block ? x.block === card?.block_key : x.page === page));
    return e ? [{ ...r, from: e.name }] : [];
  });
  const blocks = ((onBlocks?.data ?? []) as unknown as Row[]).map((r) => ({ ...r, from: ask.blocks.find((b) => b.key === r.block_key)?.title }));
  const seen = new Set<unknown>();
  return [...entries, ...blocks].sort((a, b) => ((b as Row).score as number) - ((a as Row).score as number))
    .filter((r: Row) => !seen.has(r.youtube_id) && seen.add(r.youtube_id)).slice(0, MAX_RELATED);
}

/** `related`: on a guide, what it links to (null: nothing). `waiting`: a guide being written has no entry yet, only its own list. */
export function useVideos(cardId: string | undefined, meId: string | null | undefined, related: RelatedAsk | null = null, waiting?: VideoLink[]) {
  const [videos, setVideos] = useState<LiveVideo[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'offline'>('loading');
  /** Videos you've reported or asked to have removed, so the button says so. */
  const [reported, setReported] = useState<Set<string>>(new Set());

  // As text, so a new copy of the same thing doesn't load it all again.
  const askFor = JSON.stringify(related), draft = cardId ? '' : JSON.stringify(cleanOwn(waiting) ?? '');

  const load = useCallback(async () => {
    const db = browserClient();
    if (!db) { setState('offline'); return; }
    if (!cardId) {
      const list = JSON.parse(draft || '""') as VideoLink[] | '';
      if (!list) { setVideos([]); setState('offline'); return; }
      const { by } = await readDetails(db, list.map((v) => v.id));
      setVideos(list.flatMap((v, i): LiveVideo[] => {
        const info = by.get(v.id);
        return info?.ok ? [{ id: `waiting:${v.id}`, gameId: '', youtubeId: v.id, start: v.start, addedBy: null, createdAt: '', helped: 0, notHelped: 0, score: 0, pinned: i + 1, info, mine: 0 }] : [];
      }));
      setState('ready');
      return;
    }
    const ask = JSON.parse(askFor) as RelatedAsk | null;
    const [list, others] = await Promise.all([
      db.from('videos').select(COLUMNS).eq('card_id', cardId).eq('status', 'live').limit(200),
      ask ? readRelated(db, ask).catch((): Row[] => []) : [],
    ]);
    if (list.error) { setState(missing(list.error) ? 'missing' : 'offline'); return; }
    const mineHere = (list.data ?? []) as Row[], ownIds = new Set(mineHere.map((r) => r.id));
    const rows = [...mineHere, ...others.filter((r) => !ownIds.has(r.id))];
    const [tallies, details] = rows.length
      ? await Promise.all([db.rpc('video_tallies', { ids: rows.map((r) => r.id as string) }), readDetails(db, rows.map((r) => r.youtube_id as string))])
      : [{ data: [], error: null }, { by: new Map<string, never>(), error: null }];
    const failed = tallies.error ?? details.error;
    if (failed) { setState(missing(failed) ? 'missing' : 'offline'); return; }
    const counts = new Map(((tallies.data ?? []) as Row[]).map((t) => [t.video_id as string, t]));
    let votes = new Map<string, number>();
    if (meId && rows.length) {
      const ids = rows.map((r) => r.id as string);
      const [mine, flagged] = await Promise.all([
        db.from('video_votes').select('video_id, value').eq('voter_id', meId).in('video_id', ids),
        db.from('flags').select('video_id').eq('reporter_id', meId).in('video_id', ids),
      ]);
      votes = new Map(((mine.data ?? []) as Row[]).map((v) => [v.video_id as string, v.value as number]));
      setReported(new Set(((flagged.data ?? []) as Row[]).map((f) => f.video_id as string)));
    }
    setVideos(rows.flatMap((r): LiveVideo[] => {
      const c = counts.get(r.id as string), info = details.by.get(r.youtube_id as string);
      // Private, deleted or only allowed on YouTube: not shown, so the next one moves up.
      if (!info?.ok) return [];
      return [{
        id: r.id as string, gameId: r.game_id as string, youtubeId: r.youtube_id as string, start: (r.start_seconds as number) ?? 0,
        addedBy: (r.added_by as string) ?? null, createdAt: r.created_at as string,
        helped: (c?.helped as number) ?? 0, notHelped: (c?.not_helped as number) ?? 0, score: (r.score as number) ?? 0,
        pinned: (r.pinned as number) ?? null, ...(ownIds.has(r.id) ? {} : { from: (r.from as string) ?? '' }), mine: (votes.get(r.id as string) ?? 0) as -1 | 0 | 1, info,
      }];
    }));
    setState('ready');
  }, [cardId, meId, askFor, draft]);

  useEffect(() => {
    if (!cardId && !draft) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading this entry's videos from the database
    load().catch(() => setState('offline'));
  }, [cardId, draft, load]);

  /** Adds a video to this entry; `better` is "Yes, mine's better", which counts as the adder's upvote (only where
   *  there were 3 or more, back_my_video in the database). Returns an error in plain words, or null. */
  const add = useCallback(async (youtubeId: string, start: number, better = false): Promise<string | null> => {
    const db = browserClient();
    if (!db || !meId || !cardId) return 'Sign in to add a video.';
    const { data: row, error } = await db.from('videos').insert({ card_id: cardId, youtube_id: youtubeId, start_seconds: start, added_by: meId }).select('id').single();
    if (error) return videoError(error.message, error.hint);
    if (better && row?.id) await db.rpc('back_my_video', { v: row.id as string });
    await load();
    return null;
  }, [cardId, meId, load]);

  /** Counts a play when someone taps a thumbnail: once per viewer per video per day (the database keeps to that),
   *  and a signed-out browser once per session. Never shown; it counts toward the ranking. */
  const countPlay = useCallback((id: string) => {
    const db = browserClient();
    if (!db) return;
    const day = new Date().toISOString().slice(0, 10);
    const key = meId ? `${id}:${day}` : id;
    if (counted(key)) return;
    db.rpc('count_video_play', meId ? { v: id } : { v: id, session: sessionKey() }).then(() => {}, () => {});
  }, [meId]);

  /** Votes "helped" (1) or "didn't help" (-1); the same vote again takes it back. */
  const vote = useCallback(async (id: string, value: 1 | -1): Promise<string | null> => {
    const db = browserClient();
    if (!db || !meId) return 'Sign in to vote.';
    const before = videos.find((v) => v.id === id);
    if (!before) return null;
    const next = before.mine === value ? 0 : value;
    const bump = (v: LiveVideo): LiveVideo => ({
      ...v, mine: next,
      helped: v.helped - (v.mine === 1 ? 1 : 0) + (next === 1 ? 1 : 0),
      notHelped: v.notHelped - (v.mine === -1 ? 1 : 0) + (next === -1 ? 1 : 0),
    });
    // Shown straight away; put back if the database says no.
    setVideos((list) => list.map((v) => (v.id === id ? bump(v) : v)));
    const { error } = next === 0
      ? await db.from('video_votes').delete().eq('video_id', id).eq('voter_id', meId)
      : await db.from('video_votes').upsert({ video_id: id, voter_id: meId, value: next });
    if (error) {
      setVideos((list) => list.map((v) => (v.id === id ? before : v)));
      return videoError(error.message);
    }
    return null;
  }, [meId, videos]);

  /** Reports a video to the game's moderators. A removal request from whoever added it is a
   *  report too ("Something else", with a note saying who's asking). */
  const report = useCallback(async (id: string, reason: string, note?: string): Promise<string | null> => {
    const db = browserClient();
    if (!db || !meId) return 'Sign in to report.';
    const { error } = await db.from('flags').insert({ video_id: id, reason, reporter_id: meId, note: note ?? null });
    const already = Boolean(error && /duplicate key|unique/i.test(error.message));
    if (!error || already) setReported((s) => new Set(s).add(id));
    return error ? (already ? 'You already sent this one. A moderator will take a look.' : videoError(error.message)) : null;
  }, [meId]);

  /** Takes a video down: a moderator, or whoever added it in its first hour. */
  const remove = useCallback(async (id: string): Promise<string | null> => {
    const db = browserClient();
    if (!db) return "Couldn't reach the village.";
    const { error } = await db.rpc('remove_video', { v: id });
    if (error) return videoError(error.message);
    setVideos((list) => list.filter((v) => v.id !== id));
    return null;
  }, []);

  /** Puts a video first on its entry, in place of the last one there, or takes that back: moderators only. */
  const pin = useCallback(async (id: string, on: boolean): Promise<string | null> => {
    const db = browserClient();
    if (!db) return "Couldn't reach the village.";
    const { error } = await db.rpc('pin_video', { v: id, p_on: on });
    if (error) return videoError(error.message);
    setVideos((list) => list.map((v) => ({ ...v, pinned: on && v.id === id ? 1 : null })));
    return null;
  }, []);

  // Its own first, then the related ones. The scores are the database's; nothing is worked out here.
  const ordered = useMemo(() => withRelated(videos.filter((v) => v.from === undefined), videos.filter((v) => v.from !== undefined)), [videos]);
  return useMemo(() => ({ videos: ordered, state, reported, add, vote, report, remove, pin, countPlay }), [ordered, state, reported, add, vote, report, remove, pin, countPlay]);
}

/** Whether this play was counted already: this visit for a signed-in player (the database keeps it to one a day),
 *  this browser session for a signed-out one. Marks it counted. */
const countedNow = new Set<string>();
function counted(key: string): boolean {
  let seen: string[] = [];
  try { seen = JSON.parse(sessionStorage.getItem('village:video-plays') ?? '[]'); } catch { /* private mode */ }
  if (countedNow.has(key) || seen.includes(key)) return true;
  countedNow.add(key);
  try { sessionStorage.setItem('village:video-plays', JSON.stringify([...seen, key].slice(-200))); } catch { /* private mode */ }
  return false;
}

/** A random name for this browser session, so a signed-out viewer's play counts once (nothing else is kept). */
function sessionKey(): string {
  try {
    let k = sessionStorage.getItem('village:video-session');
    if (!k) { k = crypto.randomUUID(); sessionStorage.setItem('village:video-session', k); }
    return k;
  } catch { return crypto.randomUUID(); }
}

// A pasted link's card, asked for once per video per visit. Only an answer about the video itself is kept.
const lookups = new Map<string, Promise<LookedUp>>();

export function lookUp(youtubeId: string): Promise<LookedUp> {
  let p = lookups.get(youtubeId);
  if (!p) {
    p = fetch('/api/videos/lookup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: youtubeId }) })
      .then((r) => r.json() as Promise<LookedUp>)
      .catch((): LookedUp => ({ error: 'Couldn’t reach the village. Check your connection and try again.' }));
    p.then((v) => { if (!('ok' in v)) lookups.delete(youtubeId); });
    lookups.set(youtubeId, p);
  }
  return p;
}
