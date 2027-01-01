'use client';

import { useEffect, useMemo, useState } from 'react';
import { listed, type Game } from '@/data/games';
import { useGames } from '@/components/GamesProvider';
import { RECENT_GAMES } from '@/components/home/RememberGame';
import { useAskAs, useVillager } from '@/components/useVillager';
import { browserClient } from '@/lib/supabase/browser';

/** The games you've opened on this device or built for (docs/forums.md, "Rules"), none for someone new. `ready` once
 *  what you've built has been looked up too. */
export function useYourGames(): { yours: Game[]; ready: boolean } {
  const all = useGames();
  const me = useVillager();
  const [visited, setVisited] = useState<string[]>([]);
  const [built, setBuilt] = useState<{ by: string; games: string[] } | null>(null);
  useEffect(() => {
    try {
      const v: unknown = JSON.parse(localStorage.getItem(RECENT_GAMES) ?? '[]');
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reading device storage after hydration
      if (Array.isArray(v)) setVisited(v.filter((g): g is string => typeof g === 'string'));
    } catch { /* storage unavailable: every game shows */ }
  }, []);
  const id = useAskAs(me);
  useEffect(() => {
    if (!id) return;
    let gone = false;
    const done = (games: string[]) => { if (!gone) setBuilt({ by: id, games }); };
    const db = browserClient();
    if (!db) { Promise.resolve().then(() => done([])); return () => { gone = true; }; }
    db.from('drafts').select('game_id').eq('author_id', id).order('created_at', { ascending: false }).limit(200)
      .then(({ data }) => done([...new Set((data ?? []).map((r) => r.game_id as string))]), () => done([]));
    return () => { gone = true; };
  }, [id]);
  const mine = id && built?.by === id ? built.games : null;
  const yours = useMemo(() => {
    const games = listed(all);
    return [...new Set([...visited, ...(mine ?? [])])].map((g) => games.find((x) => x.id === g)).filter((g): g is Game => Boolean(g));
  }, [all, visited, mine]);
  return { yours, ready: me === null || mine !== null };
}
