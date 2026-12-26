'use client';

import { useEffect, useMemo, useState } from 'react';
import { useGames } from '@/components/GamesProvider';
import { nameRefs } from '@/components/forum/linked';
import { spoilersOn } from '@/components/usePlayerPrefs';
import { browserClient } from '@/lib/supabase/browser';
import { onlyMessages, searchArgs, toFound, wanted, type Filters, type FoundMessage, type FoundRow, type FoundThing } from '@/lib/chat-search';
import { mentionsIn } from '@/lib/refs';
import { lookUp } from './people';
import { PAUSE_MS } from './things';

export interface Things { entries: FoundThing[]; blocks: FoundThing[] }
/** One half of an answer: what it found, or that it's still coming, or couldn't be had. */
export type Half<T> = T | 'waiting' | 'failed';
interface Answer { key: string; chats: Half<FoundMessage[]>; /** No message has every word: these come closest. */ close: boolean; things: Half<Things> }
/** The answer a result was picked from, for coming back to it. */
let left: Answer | null = null;
/** Both halves came. */
const whole = (a: Answer) => typeof a.chats !== 'string' && typeof a.things !== 'string';
const NOTHING: Things = { entries: [], blocks: [] };
/** How long chats wait for the names behind their "#" and "@" codes before showing without. */
const NAMES_MS = 500;

async function askThings(q: string, here: string, f: Filters, open: string[], signal: AbortSignal): Promise<Things> {
  // The site's own two forums have no entries.
  if (onlyMessages(f) || f.only.startsWith('_')) return NOTHING;
  const game = here.startsWith('_') ? '' : here;
  const r = await fetch(`/api/things?${new URLSearchParams({ full: '1', q, ...(game ? { game } : {}), ...(f.only ? { only: f.only } : {}), ...(open.length ? { spoilers: open.join() } : {}) })}`, { signal });
  if (!r.ok) throw new Error('offline');
  return r.json() as Promise<Things>;
}

/** The database doesn't have that function (its SQL hasn't been run). */
const NO_FUNCTION = 'PGRST202';

async function askChats(q: string, here: string, f: Filters, open: string[], signal: AbortSignal): Promise<{ chats: FoundMessage[]; close: boolean }> {
  const db = browserClient();
  if (!db) throw new Error('offline');
  const ask = async (fn: 'search_chats' | 'search_chats_close') => {
    const { data, error } = await db.rpc(fn, searchArgs(q, here, f, open)).abortSignal(signal);
    if (error && !(fn === 'search_chats_close' && error.code === NO_FUNCTION)) throw new Error(error.message);
    return ((data ?? []) as FoundRow[]).flatMap((r) => toFound(r) ?? []);
  };
  const chats = await ask('search_chats');
  // One word that's nowhere has nothing closer.
  if (chats.length || !q.includes(' ')) return { chats, close: false };
  const near = await ask('search_chats_close');
  return { chats: near, close: near.length > 0 };
}

/**
 * What the words typed find, asked once a moment after the typing stops (the "#" list's own pause). Chats show as soon as
 * they're in, and entries and Blocks when they are: a slow half never holds the chats up. Until the next answer's chats are in,
 * the last answer stays. `again`: back from a result, so the answer it was picked from is there at once. `keep` keeps it.
 */
export function useSearch(typed: string, here: string, f: Filters, again: boolean): { q: string; chats: Half<FoundMessage[]>; close: boolean; things: Half<Things>; loading: boolean; keep: () => void } {
  const games = useGames(), q = wanted(typed);
  const [got, setGot] = useState<Answer | null>(again ? left : null);
  // Answers already had, for going back a letter or taking a chip off.
  const [kept] = useState(() => new Map<string, Answer>(got && whole(got) ? [[got.key, got]] : []));
  const keep = () => { left = got; };
  const key = useMemo(() => (q ? JSON.stringify([q, f]) : ''), [q, f]);
  useEffect(() => {
    if (!key) return;
    const stop = new AbortController();
    const timer = setTimeout(async () => {
      const had = kept.get(key);
      if (had) { setGot(had); return; }
      const now: Answer = { key, chats: 'waiting', close: false, things: 'waiting' };
      // Entries that come first wait for the chats above them, so nothing moves under a finger.
      const show = () => {
        if (stop.signal.aborted || now.chats === 'waiting') return;
        setGot({ ...now });
        if (whole(now)) kept.set(key, { ...now });
      };
      const open = games.map((g) => g.id).filter(spoilersOn);
      askThings(q, here, f, open, stop.signal).then((x) => { now.things = x; }, () => { now.things = 'failed'; }).then(show);
      try {
        const { chats, close } = await askChats(q, here, f, open, stop.signal), said = chats.map((m) => m.body);
        // What their codes are called; one that can't be read says "a thing" or "someone". Late names are filled in.
        const names = Promise.all([nameRefs(said), lookUp(said.flatMap(mentionsIn))]).catch(() => {});
        let shown = false;
        names.then(() => { if (shown) { now.chats = [...chats]; show(); } });
        await Promise.race([names, new Promise((r) => setTimeout(r, NAMES_MS))]);
        now.chats = chats;
        now.close = close;
        shown = true;
      } catch { now.chats = 'failed'; }
      show();
    }, kept.has(key) ? 0 : PAUSE_MS);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [key, q, here, f, games, kept]);
  if (!key || !got) return { q, chats: 'waiting', close: false, things: 'waiting', loading: Boolean(key), keep };
  return { q, chats: got.chats, close: got.close, things: got.things, loading: got.key !== key, keep };
}
