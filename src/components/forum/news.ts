'use client';

import { useEffect, useState } from 'react';
import { browserClient } from '@/lib/supabase/browser';
import { useAccountLooked } from '@/components/useVillager';

// When a game's forum was last spoken in, for the live dot on its tab (Build 61): the time of the newest message in any of its
// chats, asked as the game opens and every couple of minutes while it's on screen. A question, not a live line: a page
// people only read holds none open (docs/database-use.md).

const EVERY_MS = 2 * 60_000;
const known = new Map<string, { at: string | null; read: number }>();

async function newest(game: string): Promise<string | null> {
  const db = browserClient(), had = known.get(game);
  if (!db) return null;
  if (had && Date.now() - had.read < EVERY_MS - 1000) return had.at;
  // Noted before the answer, so two parts of a page don't both ask.
  known.set(game, { at: had?.at ?? null, read: Date.now() });
  const { data, error } = await db.from('chat_messages').select('created_at').eq('game_id', game).eq('kind', 'chat').is('removed_at', null).order('created_at', { ascending: false }).limit(1);
  const at = error ? had?.at ?? null : (data?.[0]?.created_at as string | undefined) ?? null;
  known.set(game, { at, read: Date.now() });
  return at;
}

export function useForumNews(game: string): string | null {
  const looked = useAccountLooked();
  const [news, setNews] = useState<{ game: string; at: string | null } | null>(null);
  useEffect(() => {
    if (!looked) return;
    let gone = false;
    const look = () => { if (document.visibilityState === 'visible') newest(game).then((at) => { if (!gone) setNews({ game, at }); }, () => {}); };
    look();
    const t = setInterval(look, EVERY_MS);
    document.addEventListener('visibilitychange', look);
    return () => { gone = true; clearInterval(t); document.removeEventListener('visibilitychange', look); };
  }, [game, looked]);
  return news?.game === game ? news.at : null;
}
