// What every signed-out reader asks the database, in one place (docs/database-use.md, "Signed out"). Everyone gets the same answer to each,
// so the site asks once a minute and hands it out (src/app/api/asked/[what]/route.ts); a reader's own browser asks none of them. Signed
// in, or when our answer can't be had, the browser asks the very same question itself: both run what's here, so they can't drift apart.

import type { SupabaseClient } from '@supabase/supabase-js';
import { VOTE_COLUMNS, votesOf, type VoteRow } from './checks.ts';
import { RISING_DAYS } from './forum.ts';
import { QUESTION_COLUMNS } from './questions.ts';
import { blockThread, draftThread, type ThreadKey } from './threads.ts';

type Row = Record<string, unknown>;
type Db = SupabaseClient;
/** `game`: every question but the forum home's and the front page's. `blocks`: the Blocks it's about. */
export interface About { game: string; blocks: string[] }

/** The answer, or the database's own error, thrown: nothing half-read is ever handed out. */
function got<T>({ data, error }: { data: T; error: unknown }): NonNullable<T> {
  if (error) throw error;
  return (data ?? []) as NonNullable<T>;
}

/** How many messages a thousand-row page of the database's answers holds. */
const MOST = 1000;
/** How many players' messages each chat has. `want`: the chats, each with the updates a message of its may be kept under. */
export async function countTalk(db: Db, game: string, want: Map<ThreadKey, string[]>): Promise<Map<ThreadKey, number>> {
  // A message may be stored under an update of the thing rather than the thing itself: an entry's waiting ones, and a
  // Block's setups (src/lib/threads.ts, draftThread).
  const owner = new Map([...want].flatMap(([key, ids]) => ids.map((id) => [id, key] as const)));
  const blocks = [...want.keys()].filter((k) => k.startsWith('block:')).map((k) => k.slice(6));
  if (blocks.length) {
    for (const d of got(await db.from('drafts').select('id, card_id, block_key, action, status').eq('game_id', game).in('block_key', blocks).in('action', ['setup', 'add_block', 'add_page']))) {
      const key = draftThread({ id: d.id, cardId: d.card_id, action: d.action, status: d.status, blockKey: d.block_key });
      if (want.has(key)) owner.set(d.id, key);
    }
  }
  const ids = [...owner.keys()], keys = [...want.keys(), ...ids.map((id) => `draft:${id}`)];
  const or = [`thread_key.in.(${keys.join(',')})`, ...(ids.length ? [`linked_draft_id.in.(${ids.join(',')})`] : [])].join(',');
  const counts = new Map([...want.keys()].map((k) => [k, 0]));
  // Players' words, not notes. The database answers a thousand at a time.
  for (let from = 0; from < 10 * MOST; from += MOST) {
    const rows = got(await db.from('chat_messages').select('id, thread_key, linked_draft_id').eq('game_id', game).eq('kind', 'chat').is('removed_at', null).or(or)
      .order('id', { ascending: false }).range(from, from + MOST - 1));
    for (const m of rows) {
      const at = m.thread_key as string | null, linked = m.linked_draft_id as string | null;
      const key = at && counts.has(at) ? at : (at?.startsWith('draft:') && owner.get(at.slice(6))) || (linked && owner.get(linked));
      if (key) counts.set(key, counts.get(key)! + 1);
    }
    if (rows.length < MOST) break;
  }
  return counts;
}

export const ASKED = {
  /** When a game's forum was last spoken in, for the dot on its tab. */
  spoken: async (db: Db, { game }: About) => (got(await db.from('chat_messages').select('created_at').eq('game_id', game).eq('kind', 'chat').is('removed_at', null)
    .order('created_at', { ascending: false }).limit(1))[0]?.created_at as string | undefined) ?? null,
  /** What reached the app lately ("Just built"). */
  built: async (db: Db, { game }: About) => got(await db.from('drafts').select('id, action, block_key, decided_at, base_revision_id, card:cards(slug), author:profiles!drafts_author_id_fkey(display_name, username)')
    .eq('game_id', game).eq('status', 'stable').order('decided_at', { ascending: false }).limit(60)) as unknown as Row[],
  /** Its questions, newest first, with where each answer lives. */
  questions: async (db: Db, { game }: About) => got(await db.from('questions').select(`${QUESTION_COLUMNS}, answer:cards!questions_answer_card_id_fkey(slug, block_key, game_blocks(page_key, type))`)
    .eq('game_id', game).in('status', ['open', 'answered']).order('created_at', { ascending: false }).limit(500)) as unknown as Row[],
  /** Its Communities, and how they were voted on. */
  communities: async (db: Db, { game }: About) => {
    const [list, tallies] = await Promise.all([
      db.from('communities').select('id, game_id, kind, invite, url, name, pitch, listed_by, status, decline_reason, created_at').eq('game_id', game).in('status', ['waiting', 'live', 'declined']).order('created_at'),
      db.rpc('community_tallies', { g: game }),
    ]);
    return { list: got(list) as Row[], tallies: got(tallies) as Row[] };
  },
  /** The updates waiting on these Blocks' entries, and each one's votes. */
  waiting: async (db: Db, { game, blocks }: About) => {
    const rows = got(await db.from('drafts')
      .select('id, card_id, block_key, base_revision_id, action, kind, theory, created_at, content, source, author_id, author:profiles!drafts_author_id_fkey(display_name, username)')
      .eq('game_id', game).in('block_key', blocks).in('status', ['open', 'checking']).in('action', ['edit', 'remove'])
      .not('card_id', 'is', null).order('created_at', { ascending: true }).limit(300)) as Row[];
    const scores = rows.length ? got(await db.from('draft_scores').select(VOTE_COLUMNS).in('draft_id', rows.map((r) => r.id as string))) as VoteRow[] : [];
    return { rows, votes: votesOf(scores) };
  },
  /** How many messages these Blocks' chats have. */
  talk: async (db: Db, { game, blocks }: About) => Object.fromEntries(await countTalk(db, game, new Map(blocks.map((b) => [blockThread(b), []])))),
  /** A Tier list's counts, and how many lists they're from. */
  tiers: async (db: Db, { game, blocks: [b] }: About) => {
    const [t, n] = await Promise.all([db.rpc('tier_tallies', { g: game, b }), db.rpc('tier_list_count', { g: game, b })]);
    return { tallies: got(t) as { card_id: string; tier_key: string; lists: number }[], lists: got(n) as unknown as number };
  },
  /** The games asked for most, for the front page. */
  wanted: async (db: Db) => got(await db.rpc('wanted_games', { max_rows: 6 })) as Row[],
  /** The forum home's posts, with the votes on the ones that ask for an opinion. */
  forums: async (db: Db) => {
    const list = got(await db.rpc('forum_list', { p_scope: 'everywhere', p_days: RISING_DAYS }, { get: true })) as { posts: { id: number; topic: { kind?: string } | null }[] };
    const ids = list.posts.filter((p) => p.topic?.kind === 'opinion').map((p) => p.id);
    return { list, votes: ids.length ? got(await db.rpc('chat_vote_counts', { ids })) as Row[] : [] };
  },
};
export type What = keyof typeof ASKED;
export type Answer<W extends What> = Awaited<ReturnType<(typeof ASKED)[W]>>;

/** How long one answer is everybody's. A count is never further behind than this after a post. */
export const ASKED_S = 60;
/** Where it's asked. The Blocks in one order, so the same Page is the same address. */
export const askedPath = (what: What, { game, blocks }: Partial<About>) => {
  const q = new URLSearchParams([...(game ? [['game', game]] : []), ...[...new Set(blocks)].sort().map((b) => ['block', b])]);
  return `/api/asked/${what}${q.size ? `?${q}` : ''}`;
};

const NO_GAME: readonly What[] = ['forums', 'wanted'];
const ABOUT_BLOCKS: readonly What[] = ['waiting', 'talk', 'tiers'];
/** What an address asks, or null unless it's written exactly as askedPath writes it: an extra, doubled or reordered part would be one more address to
 *  keep an answer for, and one more read. `search`: with its "?". */
export function askedOf(what: string, search: string): { what: What; about: About } | null {
  if (!Object.hasOwn(ASKED, what)) return null;
  const w = what as What, q = new URLSearchParams(search), game = q.get('game') ?? '', blocks = q.getAll('block');
  if (NO_GAME.includes(w) ? game : !game) return null;
  if (ABOUT_BLOCKS.includes(w) ? !blocks.length : blocks.length) return null;
  if (w === 'tiers' && blocks.length !== 1) return null;
  return askedPath(w, { game, blocks }) === `/api/asked/${w}${search}` ? { what: w, about: { game, blocks } } : null;
}

/** The answers a page has had, so its parts and the next page don't ask again for what would be the same. One that already waited at the edge
 *  (its Age) is kept that much shorter, so nothing shown is ever older than ASKED_S. Undefined: no answer to be had. */
export function pathKeeper(get: (path: string) => Promise<Response>, now: () => number) {
  const had = new Map<string, { at: number; answer: Promise<unknown> }>();
  return async (path: string): Promise<unknown> => {
    const was = had.get(path);
    if (was && now() - was.at < ASKED_S * 1000) return was.answer;
    const mine = { at: now(), answer: undefined as unknown as Promise<unknown> };
    mine.answer = get(path).then((r) => {
      if (r.status !== 200) return undefined;
      mine.at = now() - (Number(r.headers.get('age')) || 0) * 1000;
      return r.json();
    }).catch(() => undefined);
    had.set(path, mine);
    const came = await mine.answer;
    if (came === undefined && had.get(path) === mine) had.delete(path);
    return came;
  };
}
export function keeper(get: (path: string) => Promise<Response>, now: () => number) {
  const ask = pathKeeper(get, now);
  return <W extends What>(what: W, about: Partial<About>) => ask(askedPath(what, about)) as Promise<Answer<W> | undefined>;
}
