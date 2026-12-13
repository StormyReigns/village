import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from './supabase/config';
import { appTag } from './app-data';
import { isVideoId, oembedUrl, toVideoInfo } from './videos';
import { cardBuilders, gameBuilders, type CreditRow, type MarketDayThanks } from './credits';
import { rankTable, type RankTable } from './builder-credit';
import { avatarOf } from './avatar';
import type { Credit } from './just-built';

// What credits read from the village's records (docs/rewards.md): who built an entry (its share
// picture), a game's builders and the creators whose videos it features (its credits page), Market Day
// thanks and Founding Builder spots (the front page). All of it is public. Cached like the apps, and
// refreshed when a moderator publishes. Before the rewards SQL is run, the newer parts read as empty.

const db = () => createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
// The whole profile (all of it is public): its picture column may not exist yet where the pictures SQL isn't run.
const AUTHOR = 'author_id, action, decided_at, author:profiles!drafts_author_id_fkey(*)';
export const FOUNDING = 'founding-builder';

/** Everyone whose change to this entry reached the app, the latest first. */
export async function entryCredits(gameId: string, cardId: string | undefined): Promise<Credit[]> {
  'use cache';
  cacheTag(appTag(gameId));
  cacheLife('hours');
  if (!supabaseConfigured || !cardId) return [];
  const { data, error } = await db().from('drafts').select(AUTHOR).eq('card_id', cardId).eq('status', 'stable').limit(200);
  return error ? [] : cardBuilders((data ?? []) as unknown as CreditRow[]);
}

/** Everyone whose change to any of these entries reached the app (a whole Block), the latest first. */
export async function blockCredits(gameId: string, cardIds: string[]): Promise<Credit[]> {
  'use cache';
  cacheTag(appTag(gameId));
  cacheLife('hours');
  if (!supabaseConfigured || !cardIds.length) return [];
  const { data, error } = await db().from('drafts').select(AUTHOR).in('card_id', cardIds.slice(0, 300)).eq('status', 'stable').limit(1000);
  return error ? [] : cardBuilders((data ?? []) as unknown as CreditRow[]);
}

/** Founding Builder numbers, as [profile id, number] pairs. */
export async function foundingNumbers(gameIds: string[]): Promise<[string, number][]> {
  'use cache';
  for (const id of gameIds) cacheTag(appTag(id));
  cacheLife('hours');
  if (!supabaseConfigured) return [];
  const { data, error } = await db().from('badge_awards').select('profile_id, number').eq('badge_key', FOUNDING).limit(1000);
  if (error) return [];
  return ((data ?? []) as { profile_id: string; number: number | null }[]).flatMap((r) => (r.number ? [[r.profile_id, r.number] as [string, number]] : []));
}

/** How many Founding Builder numbers are taken, of how many. Null before the rewards SQL is run. */
export async function foundingSpots(gameIds: string[]): Promise<{ taken: number; of: number } | null> {
  'use cache';
  for (const id of gameIds) cacheTag(appTag(id));
  cacheLife('hours');
  if (!supabaseConfigured) return null;
  const [badge, taken] = await Promise.all([
    db().from('badges').select('max_awards').eq('key', FOUNDING).maybeSingle(),
    db().from('badge_awards').select('profile_id', { count: 'exact', head: true }).eq('badge_key', FOUNDING),
  ]);
  if (badge.error || taken.error || !badge.data?.max_awards) return null;
  return { taken: taken.count ?? 0, of: badge.data.max_awards as number };
}

/** Every published Draft of a game, with who wrote it, for its credits page. */
export async function gameCreditRows(gameId: string): Promise<CreditRow[]> {
  'use cache';
  cacheTag(appTag(gameId));
  cacheLife('hours');
  if (!supabaseConfigured) return [];
  const { data, error } = await db().from('drafts').select(AUTHOR).eq('game_id', gameId).eq('status', 'stable').limit(5000);
  return error ? [] : (data ?? []) as unknown as CreditRow[];
}

/** Every row a query gives, a page of 1000 at a time (Supabase sends at most 1000 per request). */
async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>, max = 20000): Promise<T[] | null> {
  const out: T[] = [];
  for (let from = 0; from < max; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) return null;
    out.push(...((data ?? []) as T[]));
    if ((data ?? []).length < 1000) break;
  }
  return out;
}

/**
 * Every builder's rank, village-wide (docs/rewards.md, "Builder credit everywhere"): their changes in any app (each
 * published Draft, as titles count them), Founding Builder number and the Founder's mark, by profile id. Titles are
 * worked out from these by `roleTitle`, the same ladder profiles use. Cached, and refreshed when any game publishes,
 * so a game page never counts Drafts while it loads.
 */
export async function builderRanks(gameIds: string[]): Promise<RankTable> {
  'use cache';
  for (const id of gameIds) cacheTag(appTag(id));
  cacheLife('hours');
  if (!supabaseConfigured) return {};
  const [rows, founding, founders] = await Promise.all([
    allRows<{ author_id: string; author: { username: string | null } | { username: string | null }[] | null }>((from, to) =>
      db().from('drafts').select('author_id, author:profiles!drafts_author_id_fkey(username)').eq('status', 'stable').order('id').range(from, to)),
    foundingNumbers(gameIds),
    db().from('profiles').select('id').eq('is_founder', true).limit(10),
  ]);
  if (!rows) return {};
  const flat = rows.map((r) => ({ author_id: r.author_id, username: (Array.isArray(r.author) ? r.author[0] : r.author)?.username ?? null }));
  return rankTable(flat, founding, founders.error ? [] : ((founders.data ?? []) as { id: string }[]).map((p) => p.id));
}

/** A game's credit: its top builders (most changes first), how many there are, and each Block's builders (latest first). */
export interface GameCredits { top: Credit[]; total: number; blocks: Record<string, Credit[]> }

/** Who built a game and each of its Blocks, from its published Drafts. Cached like the app. */
export async function gameCredits(gameId: string): Promise<GameCredits> {
  'use cache';
  cacheTag(appTag(gameId));
  cacheLife('hours');
  const none = { top: [], total: 0, blocks: {} };
  if (!supabaseConfigured) return none;
  type Row = CreditRow & { block_key: string | null };
  const rows = await allRows<Row>((from, to) => db().from('drafts')
    .select('author_id, action, decided_at, block_key, author:profiles!drafts_author_id_fkey(username, display_name)')
    .eq('game_id', gameId).eq('status', 'stable').order('id').range(from, to));
  if (!rows) return none;
  const everyone = gameBuilders(rows).map(({ id, name, username }) => ({ id, name, ...(username ? { username } : {}) }));
  const byBlock = new Map<string, Row[]>();
  for (const r of rows) if (r.block_key) byBlock.set(r.block_key, [...(byBlock.get(r.block_key) ?? []), r]);
  const blocks = Object.fromEntries([...byBlock].map(([key, rs]) => [key, cardBuilders(rs).slice(0, 12)]));
  return { top: everyone.slice(0, 12), total: everyone.length, blocks };
}

/** A video on one of the game's entries, credited as YouTube credits it. */
export interface GameVideo { youtubeId: string; card: string; title: string; channel: string; channelUrl: string | null }

/** Every live video on the game's entries, with its creator. Videos YouTube no longer knows are left out. */
export async function gameVideos(gameId: string, max = 150): Promise<GameVideo[]> {
  'use cache';
  cacheLife('hours');
  if (!supabaseConfigured) return [];
  const { data, error } = await db().from('videos').select('youtube_id, card_id')
    .eq('game_id', gameId).eq('status', 'live').not('card_id', 'is', null).order('created_at', { ascending: true }).limit(max);
  if (error) return [];
  const rows = ((data ?? []) as { youtube_id: string; card_id: string }[]).filter((r) => isVideoId(r.youtube_id));
  const info = new Map<string, Promise<ReturnType<typeof toVideoInfo>>>();
  const ask = (id: string) => info.get(id) ?? info.set(id, fetch(oembedUrl(id), { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(4000) })
    .then(async (res) => toVideoInfo(res.status, res.ok ? await res.json().catch(() => null) : null))
    .catch(() => toVideoInfo(0, null))).get(id)!;
  const found = await Promise.all(rows.map(async (r) => {
    const v = await ask(r.youtube_id);
    return v.ok ? { youtubeId: r.youtube_id, card: r.card_id, title: v.title, channel: v.channel, channelUrl: v.channelUrl } : null;
  }));
  return found.filter((v): v is GameVideo => v !== null);
}

/**
 * The newest Market Days' thanks across these games (up to two, so the front page can still show last
 * week's on a Sunday before the new one is kept). Which one shows is picked in the browser.
 */
export async function recentThanks(games: { id: string; shortTitle: string }[]): Promise<MarketDayThanks[]> {
  'use cache';
  for (const g of games) cacheTag(appTag(g.id));
  cacheLife('hours');
  if (!supabaseConfigured || !games.length) return [];
  const [res, founding] = await Promise.all([
    db().from('market_day_builders').select('game_id, market_day, profile_id, changes, place, profile:profiles(*)')
      .in('game_id', games.map((g) => g.id)).order('market_day', { ascending: false }).order('place').limit(200),
    foundingNumbers(games.map((g) => g.id)),
  ]);
  if (res.error) return [];
  const numbers = new Map(founding);
  const title = new Map(games.map((g) => [g.id, g.shortTitle]));
  type Row = { game_id: string; market_day: string; profile_id: string; changes: number; place: number; profile: { display_name: string | null; username: string | null; picture?: string | null; avatar_url?: string | null } | null };
  const days = new Map<string, MarketDayThanks>();
  for (const r of (res.data ?? []) as unknown as Row[]) {
    const p = Array.isArray(r.profile) ? r.profile[0] : r.profile;
    const day = days.get(r.market_day) ?? { day: r.market_day, builders: [] };
    const f = numbers.get(r.profile_id);
    day.builders.push({
      id: r.profile_id, name: p?.display_name || p?.username || 'a villager', ...(p?.username ? { username: p.username } : {}),
      game: title.get(r.game_id) ?? r.game_id, changes: r.changes, place: r.place, ...(f ? { founding: f } : {}), avatar: avatarOf(p),
    });
    days.set(r.market_day, day);
  }
  return [...days.values()].slice(0, 2);
}
