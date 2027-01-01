import type { browserClient } from '@/lib/supabase/browser';
import { REPORTS } from '@/lib/inbox';

// Your unread notices that are counted somewhere other than the bell: reports (the bubble, chat/badge.ts) and news about your updates (the
// hammer, work.ts). Both numbers open with the page, so they come from one question (Build 77).

export interface Unread { id: number; type: string; game_id: string | null; payload: { message?: number; flag?: number; concern?: number } | null }
const NEWS = 'draft_activity';
/** An answer this fresh does for both as a page opens. Whoever knows something changed asks anew. */
const SAME_MS = 3000;
const MOST = 300;
let had: { me: string; at: number; answer: Promise<Unread[] | null> } | null = null;

type Db = NonNullable<ReturnType<typeof browserClient>>;
async function ask(db: Db, me: string, types: string[], most: number, game?: string): Promise<Unread[]> {
  let q = db.from('inbox').select('id, type, game_id, payload').eq('profile_id', me).in('type', types).is('read_at', null);
  if (game) q = q.eq('game_id', game);
  const { data, error } = await q.order('id', { ascending: false }).limit(most);
  if (error) throw error;
  return (data ?? []) as Unread[];
}
/** Both kinds, or null when there are more than one question brings: then each asks for its own, so neither hides the other. */
function both(db: Db, me: string, fresh: boolean): Promise<Unread[] | null> {
  if (!fresh && had?.me === me && performance.now() - had.at < SAME_MS) return had.answer;
  const mine = { me, at: performance.now(), answer: ask(db, me, [...REPORTS, NEWS], MOST).then((all) => (all.length < MOST ? all : null)) };
  had = mine;
  mine.answer.catch(() => { if (had === mine) had = null; });
  return mine.answer;
}

/** Reports and concerns you haven't opened, the newest first. */
export const unreadReports = async (db: Db, me: string, fresh: boolean): Promise<Unread[]> =>
  (await both(db, me, fresh))?.filter((x) => REPORTS.includes(x.type)) ?? ask(db, me, REPORTS, 200);
/** News about your updates in this game: how many. */
export const unreadNews = async (db: Db, me: string, game: string, fresh: boolean): Promise<number> =>
  ((await both(db, me, fresh))?.filter((x) => x.type === NEWS && x.game_id === game) ?? await ask(db, me, [NEWS], 100, game)).length;
