'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { browserClient } from '@/lib/supabase/browser';
import { useAccountLooked } from '@/components/useVillager';

// When a game's forum was last spoken in, for the live dot on its tab (Build 61): the time of the newest message in any of its
// chats, asked as the game opens and every couple of minutes while it's on screen. A question, not a live line: a page
// people only read holds none open (docs/database-use.md). On the forum itself nobody asks: it has just read those chats, and tells (Build 77).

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

const TOLD = 'village:forum-news';
/** A game's forum says when it was last spoken in, from the chats it has loaded. */
export function useTellNews(game: string, at: string | null) {
  useEffect(() => {
    if (!at) return;
    known.set(game, { at, read: Date.now() });
    window.dispatchEvent(new Event(TOLD));
  }, [game, at]);
}

export function useForumNews(game: string): string | null {
  const looked = useAccountLooked(), onForum = usePathname() === `/g/${game}/forum`;
  const [news, setNews] = useState<{ game: string; at: string | null } | null>(null);
  useEffect(() => {
    if (onForum) {
      // What was said before you came shows as it loads; what's said while you're here at the same pace as anywhere else.
      const came = Date.now();
      const hear = () => { const had = known.get(game); if (had) setNews({ game, at: had.at }); };
      const told = () => { const had = known.get(game); if (had?.at && Date.parse(had.at) <= came) hear(); };
      const look = () => { if (document.visibilityState === 'visible') hear(); };
      told();
      window.addEventListener(TOLD, told);
      const t = setInterval(look, EVERY_MS);
      return () => { window.removeEventListener(TOLD, told); clearInterval(t); };
    }
    if (!looked) return;
    let gone = false;
    const look = () => { if (document.visibilityState === 'visible') newest(game).then((at) => { if (!gone) setNews({ game, at }); }, () => {}); };
    look();
    const t = setInterval(look, EVERY_MS);
    document.addEventListener('visibilitychange', look);
    return () => { gone = true; clearInterval(t); document.removeEventListener('visibilitychange', look); };
  }, [game, looked, onForum]);
  return news?.game === game ? news.at : null;
}
