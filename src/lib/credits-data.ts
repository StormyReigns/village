import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from './supabase/config';
import { appTag } from './cache-tags';
import { isVideoId, oembedUrl, toVideoInfo } from './videos';
import { type MarketDayThanks } from './credits';
import { builtByOf, rankBuilders, unpackEntry, type LiveBuilder, type PackedEntryCredit } from './live-credit';
import { rankTable, type RankTable } from './builder-credit';
import { avatarOf } from './avatar';
import type { Credit } from './just-built';

// What credits read from the village's records (docs/rewards.md): who built an entry, a Block and a game, from
// what's live (entry_credit and builder_credit, 20261219300000_builder_credit.sql), the creators whose videos a game
// features, Market Day thanks and Founding Builder spots. All of it is public. Cached like the apps, and refreshed
// when a moderator publishes. Before the SQL is run, the newer parts read as empty.

const db = () => createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
export const FOUNDING = 'founding-builder';

/**
 * What a builder credit read gives: `ok` is false when any part of it couldn't be read. That answer still shows (empty,
 * or without some names), but it's kept for about a minute instead of an hour (keep), so one failed read never leaves a
 * game without its builders. A cached read made of others passes their `ok` on: its own lifetime is the one that counts.
 */
interface Read<T> { data: T; ok: boolean }
function keep<T>(data: T, ok: boolean): Read<T> {
  if (ok) cacheLife('hours'); else cacheLife('minutes');
  return { data, ok };
}

type Profile = { username: string | null; display_name: string | null; picture?: string | null; avatar_url?: string | null; is_founder?: boolean };

/** Profiles by id, 200 at a time (all of a profile is public; its picture column may not exist yet, so all of it). */
async function profilesOf(ids: string[]): Promise<Read<Map<string, Profile>>> {
  const out = new Map<string, Profile>();
  let ok = true;
  const unique = [...new Set(ids)];
  for (let i = 0; i < unique.length; i += 200) {
    const { data, error } = await db().from('profiles').select('*').in('id', unique.slice(i, i + 200));
    if (error) { ok = false; continue; }
    for (const p of data ?? []) out.set(p.id as string, p as Profile);
  }
  return { data: out, ok };
}

const nameOf = (p: Profile | undefined) => p?.display_name || p?.username || 'a villager';

async function readEntryCredit(gameId: string): Promise<Read<PackedEntryCredit>> {
  'use cache: remote';
  cacheTag(appTag(gameId));
  const none: PackedEntryCredit = { people: {}, entries: {} };
  if (!supabaseConfigured) return keep(none, true);
  const { data, error } = await db().rpc('entry_credit', { g: gameId });
  if (error || !data) return keep(none, false);
  const rows = data as { card_id: string; added_by: string | null; fixed_by: string[] | null }[];
  const ids = rows.flatMap((r) => [...(r.added_by ? [r.added_by] : []), ...(r.fixed_by ?? [])]);
  const { data: profiles, ok } = await profilesOf(ids);
  const people: PackedEntryCredit['people'] = {};
  for (const id of new Set(ids)) {
    const p = profiles.get(id);
    people[id] = { id, name: nameOf(p), ...(p?.username ? { username: p.username } : {}) };
  }
  return keep({ people, entries: Object.fromEntries(rows.map((r) => [r.card_id, [r.added_by, r.fixed_by ?? []] as [string | null, string[]]])) }, ok);
}

/**
 * Each entry's credit in a game (docs/rewards.md, "Credit from what's live"): who added it and whose fixes still show,
 * each person once. Empty before the builder credit SQL is run.
 */
export const entryCreditPacked = async (gameId: string): Promise<PackedEntryCredit> => (await readEntryCredit(gameId)).data;

/** Who built this entry (its share picture): whoever added it, then whose fixes still show, latest first. */
export async function entryCredits(gameId: string, cardId: string | undefined): Promise<Credit[]> {
  if (!cardId) return [];
  const e = unpackEntry(await entryCreditPacked(gameId), cardId);
  return e ? [...(e.added ? [e.added] : []), ...e.fixed] : [];
}

/** Everyone credited on any of these entries (a whole Block), whoever is on the most of them first. */
export async function blockCredits(gameId: string, cardIds: string[]): Promise<Credit[]> {
  return builtByOf(await entryCreditPacked(gameId), cardIds);
}

async function readFounding(gameIds: string[]): Promise<Read<[string, number][]>> {
  'use cache: remote';
  for (const id of gameIds) cacheTag(appTag(id));
  if (!supabaseConfigured) return keep([], true);
  const { data, error } = await db().from('badge_awards').select('profile_id, number').eq('badge_key', FOUNDING).limit(1000);
  if (error) return keep([], false);
  return keep(((data ?? []) as { profile_id: string; number: number | null }[]).flatMap((r) => (r.number ? [[r.profile_id, r.number] as [string, number]] : [])), true);
}
/** Founding Builder numbers, as [profile id, number] pairs. */
export const foundingNumbers = async (gameIds: string[]): Promise<[string, number][]> => (await readFounding(gameIds)).data;

/** How many Founding Builder numbers are taken, of how many. Null before the rewards SQL is run. */
export async function foundingSpots(gameIds: string[]): Promise<{ taken: number; of: number } | null> {
  'use cache: remote';
  for (const id of gameIds) cacheTag(appTag(id));
  if (!supabaseConfigured) return keep(null, true).data;
  const [badge, taken] = await Promise.all([
    db().from('badges').select('max_awards').eq('key', FOUNDING).maybeSingle(),
    db().from('badge_awards').select('profile_id', { count: 'exact', head: true }).eq('badge_key', FOUNDING),
  ]);
  if (badge.error || taken.error) return keep(null, false).data;
  return keep(badge.data?.max_awards ? { taken: taken.count ?? 0, of: badge.data.max_awards as number } : null, true).data;
}

type CreditCountRow = { game_id: string; profile_id: string; entries: number; fixes: number; confirmed: number; answers: number; helpful: number; week: number; moderator: boolean };

/** Builder credit rows as Builders page rows, by game: names, pictures and Founding numbers, the most credit first. */
async function asBuilders(rows: CreditCountRow[], gameIds: string[]): Promise<Read<Record<string, LiveBuilder[]>>> {
  const [{ data: profiles, ok }, founding] = await Promise.all([profilesOf(rows.map((r) => r.profile_id)), readFounding(gameIds)]);
  const numbers = new Map(founding.data);
  const by: Record<string, LiveBuilder[]> = {};
  for (const r of rows) {
    const p = profiles.get(r.profile_id);
    const f = numbers.get(r.profile_id);
    (by[r.game_id] ??= []).push({
      id: r.profile_id, name: nameOf(p), ...(p?.username ? { username: p.username } : {}), avatar: avatarOf(p),
      entries: r.entries, fixes: r.fixes, confirmed: r.confirmed, answers: r.answers, helpful: r.helpful ?? 0, week: r.week,
      ...(r.moderator ? { moderator: true } : {}), ...(f ? { founding: f } : {}), ...(p?.is_founder ? { founder: true } : {}),
    });
  }
  for (const g of Object.keys(by)) by[g] = rankBuilders(by[g]);
  return { data: by, ok: ok && founding.ok };
}

async function readGameBuilders(gameId: string): Promise<Read<LiveBuilder[]>> {
  'use cache: remote';
  cacheTag(appTag(gameId));
  if (!supabaseConfigured) return keep([], true);
  const { data, error } = await db().rpc('builder_credit', { g: gameId, who: null });
  if (error || !data) return keep([], false);
  const by = await asBuilders(data as CreditCountRow[], [gameId]);
  return keep(by.data[gameId] ?? [], by.ok);
}
/** A game's builders, the most credit first: what's live of theirs and credit from others. Its footer counts these. */
export const gameBuilderCredit = async (gameId: string): Promise<LiveBuilder[]> => (await readGameBuilders(gameId)).data;

async function readVillageBuilders(gameIds: string[]): Promise<Read<Record<string, LiveBuilder[]>>> {
  'use cache: remote';
  for (const id of gameIds) cacheTag(appTag(id));
  if (!supabaseConfigured) return keep({}, true);
  const { data, error } = await db().rpc('builder_credit', { g: null, who: null });
  if (error || !data) return keep({}, false);
  const by = await asBuilders((data as CreditCountRow[]).filter((r) => gameIds.includes(r.game_id)), gameIds);
  return keep(by.data, by.ok);
}
/** Every game's builders at once, by game: the village-wide Builders page and the front page's row. */
export const villageBuilderCredit = async (gameIds: string[]): Promise<Record<string, LiveBuilder[]>> => (await readVillageBuilders(gameIds)).data;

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
  'use cache: remote';
  for (const id of gameIds) cacheTag(appTag(id));
  if (!supabaseConfigured) return keep<RankTable>({}, true).data;
  const [rows, founding, founders] = await Promise.all([
    allRows<{ author_id: string; author: { username: string | null } | { username: string | null }[] | null }>((from, to) =>
      db().from('drafts').select('author_id, author:profiles!drafts_author_id_fkey(username)').eq('status', 'stable').order('id').range(from, to)),
    readFounding(gameIds),
    db().from('profiles').select('id').eq('is_founder', true).limit(10),
  ]);
  if (!rows) return keep<RankTable>({}, false).data;
  const flat = rows.map((r) => ({ author_id: r.author_id, username: (Array.isArray(r.author) ? r.author[0] : r.author)?.username ?? null }));
  const table = rankTable(flat, founding.data, founders.error ? [] : ((founders.data ?? []) as { id: string }[]).map((p) => p.id));
  return keep(table, founding.ok && !founders.error).data;
}

/**
 * A game's credit for the game app: its builders (the most credit first) and how many, each Block's builders (whoever is
 * on the most of its entries first) and each entry's, all from what's live.
 */
export interface GameCredits { top: Credit[]; total: number; blocks: Record<string, Credit[]>; entries: PackedEntryCredit }

/** Who built a game, its Blocks and its entries. Cached like the app; the browser reads it from /api/builders/<game>. */
export async function gameCredits(gameId: string): Promise<GameCredits> {
  'use cache: remote';
  cacheTag(appTag(gameId));
  const none: GameCredits = { top: [], total: 0, blocks: {}, entries: { people: {}, entries: {} } };
  if (!supabaseConfigured) return keep(none, true).data;
  const [game, entry, cards] = await Promise.all([
    readGameBuilders(gameId), readEntryCredit(gameId),
    allRows<{ id: string; block_key: string }>((from, to) => db().from('cards').select('id, block_key').eq('game_id', gameId).order('id').range(from, to)),
  ]);
  const builders = game.data, entries = entry.data;
  const byBlock = new Map<string, string[]>();
  for (const c of cards ?? []) if (entries.entries[c.id]) byBlock.set(c.block_key, [...(byBlock.get(c.block_key) ?? []), c.id]);
  const blocks = Object.fromEntries([...byBlock].map(([key, ids]) => [key, builtByOf(entries, ids).slice(0, 12)]));
  const top = builders.slice(0, 12).map(({ id, name, username }) => ({ id, name, ...(username ? { username } : {}) }));
  return keep({ top, total: builders.length, blocks, entries }, game.ok && entry.ok && cards !== null).data;
}

/** A video on one of the game's entries, credited as YouTube credits it. */
export interface GameVideo { youtubeId: string; card: string; title: string; channel: string; channelUrl: string | null }

/**
 * A video's title and channel, from YouTube's oEmbed, kept for days: YouTube is asked once per video, not on every
 * page view (Build 7). A video YouTube no longer knows reads as not ok.
 */
async function videoInfo(id: string): Promise<ReturnType<typeof toVideoInfo>> {
  'use cache';
  cacheLife('days');
  return fetch(oembedUrl(id), { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(4000) })
    .then(async (res) => toVideoInfo(res.status, res.ok ? await res.json().catch(() => null) : null))
    .catch(() => toVideoInfo(0, null));
}

/** Every live video on the game's entries, with its creator. Videos YouTube no longer knows are left out. */
export async function gameVideos(gameId: string, max = 150): Promise<GameVideo[]> {
  'use cache: remote';
  cacheTag(appTag(gameId));
  if (!supabaseConfigured) return keep([], true).data;
  const { data, error } = await db().from('videos').select('youtube_id, card_id')
    .eq('game_id', gameId).eq('status', 'live').not('card_id', 'is', null).order('created_at', { ascending: true }).limit(max);
  if (error) return keep([], false).data;
  const rows = ((data ?? []) as { youtube_id: string; card_id: string }[]).filter((r) => isVideoId(r.youtube_id));
  const found = await Promise.all(rows.map(async (r) => {
    const v = await videoInfo(r.youtube_id);
    return v.ok ? { youtubeId: r.youtube_id, card: r.card_id, title: v.title, channel: v.channel, channelUrl: v.channelUrl } : null;
  }));
  return keep(found.filter((v): v is GameVideo => v !== null), true).data;
}

/**
 * The newest Market Days' thanks across these games (up to two, so the front page can still show last
 * week's on a Sunday before the new one is kept). Which one shows is picked in the browser.
 */
export async function recentThanks(games: { id: string; shortTitle: string }[]): Promise<MarketDayThanks[]> {
  'use cache: remote';
  for (const g of games) cacheTag(appTag(g.id));
  if (!supabaseConfigured || !games.length) return keep([], true).data;
  const [res, founding] = await Promise.all([
    db().from('market_day_builders').select('game_id, market_day, profile_id, changes, place, profile:profiles(*)')
      .in('game_id', games.map((g) => g.id)).order('market_day', { ascending: false }).order('place').limit(200),
    foundingNumbers(games.map((g) => g.id)),
  ]);
  if (res.error) return keep([], false).data;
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
  return keep([...days.values()].slice(0, 2), true).data;
}
