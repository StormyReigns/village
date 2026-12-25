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

export interface Found { chats: FoundMessage[]; entries: FoundThing[]; blocks: FoundThing[] }
type Answer = { key: string; found: Found } | { key: string; found: null };

async function ask(q: string, here: string, f: Filters, open: string[], signal: AbortSignal): Promise<Found> {
  const db = browserClient();
  if (!db) throw new Error('offline');
  const place = (code: string) => (code.startsWith('_') ? '' : code);
  // The site's own two forums have no entries.
  const things = onlyMessages(f) || f.only.startsWith('_') ? null
    : fetch(`/api/things?${new URLSearchParams({ full: '1', q, ...(place(here) ? { game: place(here) } : {}), ...(f.only ? { only: f.only } : {}), ...(open.length ? { spoilers: open.join() } : {}) })}`, { signal })
      .then((r) => { if (!r.ok) throw new Error('offline'); return r.json() as Promise<Pick<Found, 'entries' | 'blocks'>>; });
  const [{ data, error }, named] = await Promise.all([db.rpc('search_chats', searchArgs(q, here, f, open)).abortSignal(signal), things]);
  if (error) throw new Error(error.message);
  const chats = ((data ?? []) as FoundRow[]).flatMap((r) => toFound(r) ?? []);
  // What their "#" and "@" codes are called; one that can't be read says "a thing" or "someone".
  const said = chats.map((m) => m.body);
  await Promise.all([nameRefs(said), lookUp(said.flatMap(mentionsIn))]).catch(() => {});
  return { chats, entries: named?.entries ?? [], blocks: named?.blocks ?? [] };
}

/**
 * What the words typed find, asked once a moment after the typing stops (the "#" list's own pause). Until the next answer
 * is in, the last one stays. `found` null: nothing asked yet.
 */
export function useSearch(typed: string, here: string, f: Filters): { q: string; found: Found | null; state: 'idle' | 'loading' | 'ready' | 'offline' } {
  const games = useGames(), q = wanted(typed);
  const [got, setGot] = useState<Answer | null>(null);
  // Answers already had, for going back a letter or taking a chip off.
  const [kept] = useState(() => new Map<string, Found>());
  const key = useMemo(() => (q ? JSON.stringify([q, f]) : ''), [q, f]);
  useEffect(() => {
    if (!key) return;
    const stop = new AbortController();
    const timer = setTimeout(async () => {
      const had = kept.get(key);
      if (had) { setGot({ key, found: had }); return; }
      try {
        const found = await ask(q, here, f, games.map((g) => g.id).filter(spoilersOn), stop.signal);
        if (stop.signal.aborted) return;
        kept.set(key, found);
        setGot({ key, found });
      } catch { if (!stop.signal.aborted) setGot({ key, found: null }); }
    }, kept.has(key) ? 0 : PAUSE_MS);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [key, q, here, f, games, kept]);
  if (!key) return { q, found: null, state: 'idle' };
  const state = got?.key !== key ? 'loading' : got.found ? 'ready' : 'offline';
  return { q, found: got?.found ?? null, state };
}
