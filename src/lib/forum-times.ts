import 'server-only';
import { cacheLife } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import { listed } from '@/data/games';
import { getGames } from './games-data';
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from './supabase/config';

/** When each forum was last spoken in, by placeCode (a game's id, "_site", "_talk"): null for one nobody has. */
export type ForumTimes = Record<string, string | null>;

// One small question a forum, for everyone at once and kept 5 minutes, so opening the forum home asks the database nothing for
// it (docs/database-use.md). What's said meanwhile comes from the posts the page reads itself (ForumsHome.tsx).
async function readTimes(games: string[]): Promise<ForumTimes> {
  'use cache: remote';
  if (!supabaseConfigured) { cacheLife('hours'); return {}; }
  const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const newest = (scope: string, game?: string) => {
    const q = db.from('chat_messages').select('created_at').eq('scope', scope).eq('kind', 'chat').is('removed_at', null);
    return (game ? q.eq('game_id', game) : q).order('created_at', { ascending: false }).limit(1);
  };
  const all = await Promise.all([...games.map((g) => newest('game', g)), newest('site'), newest('talk')]);
  // One that failed is asked again within a minute or so.
  if (all.some((r) => r.error)) cacheLife('minutes'); else cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  return Object.fromEntries([...games, '_site', '_talk'].map((code, i) => [code, (all[i].data?.[0]?.created_at as string | undefined) ?? null]));
}

export const forumTimes = async (): Promise<ForumTimes> => readTimes(listed(await getGames()).map((g) => g.id).sort());
