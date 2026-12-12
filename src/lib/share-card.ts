import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import type { Block, Entry, Page } from '@/data/pages';
import type { Game } from '@/data/games';
import { findGame } from './games-data';
import { getApp } from './app-data';
import { resolveItem, sharePath } from '@/data/pages/links';
import { factsText, shareFacts, type ShareFacts } from './share-facts';
import { shadeHex } from './shades';
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from './supabase/config';
import { communityTier, countsByCard, inLimits, tiersOf, type Tier } from './tiers';
import { blockVersion, clipBytes, entryVersion, firstSentence, newest, shortDate, shownEntries, tierLine, tierVersion } from './share-version';

// Everything a shared Block or entry needs for its preview (docs/blocks/discord.md): the share
// card picture, the page's title and description, and Discord's component embed all read this, so
// they agree. Spoiler-safe: only what a signed-out visitor sees by default is named, pictured or
// counted.

export interface TierData {
  rows: { card_id: string; tier_key: string; lists: number }[];
  /** How many submitted lists. */
  total: number;
  /** When the community list last changed, or null (no lists, or the date isn't available yet). */
  stamp: string | null;
  ok: boolean;
}

/** A Tier list Block's community tallies, read as a signed-out visitor. Cached for a minute or so. */
export async function getTierData(gameId: string, blockKey: string): Promise<TierData> {
  'use cache';
  cacheTag(`tiers:${gameId}:${blockKey}`);
  cacheLife('minutes');
  if (!supabaseConfigured) return { rows: [], total: 0, stamp: null, ok: false };
  const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const [t, n, s] = await Promise.all([
    db.rpc('tier_tallies', { g: gameId, b: blockKey }),
    db.rpc('tier_list_count', { g: gameId, b: blockKey }),
    // Added 2026-12-12 (20261212120000_tier_list_stamp.sql); until it's run, the date falls back.
    db.rpc('tier_list_stamp', { g: gameId, b: blockKey }),
  ]);
  if (t.error || n.error) {
    console.warn(`[share card] couldn't read the ${gameId}/${blockKey} community list: ${(t.error ?? n.error)?.message}`);
    return { rows: [], total: 0, stamp: null, ok: false };
  }
  return { rows: (t.data ?? []) as TierData['rows'], total: (n.data as number) ?? 0, stamp: s.error ? null : ((s.data as string | null) ?? null), ok: true };
}

export interface TierRow {
  tier: Tier;
  /** Its place, best first (for its color). */
  index: number;
  /** Settled pieces first, as on the board. */
  entries: { entry: Entry; settled: boolean }[];
}

export interface ShareInfo {
  game: Game;
  page: Page;
  block: Block;
  entry?: Entry;
  /** Entries: the key facts (src/lib/share-facts.ts), the answer every share format shows. */
  facts?: ShareFacts;
  kind: 'entry' | 'block' | 'tier';
  /** What the card may show: the Block's entries (or the ranked Block's, for a tier list) a visitor sees. */
  shown: Entry[];
  /** Tier lists: the community list, and the Block it ranks. */
  tiers?: { rows: TierRow[]; all: Tier[]; total: number; ranked: Block };
  /** When the content last changed (ISO), or null. */
  updatedAt: string | null;
  /** The short content version for ?v= (src/lib/share-version.ts). */
  version: string;
  /** The share path, without ?v=. */
  path: string;
  /** "Unit tiers · Fortune's Weave". */
  title: string;
  /** One human line, no date: what the card says in words (the embed uses it too). */
  summary: string;
  /** The page's description: "Updated Dec 12 · …", under 300 bytes (Discord cuts at 350). */
  description: string;
  /** The Page's color in this game's shade, for Discord's edge and the embed. */
  color: string;
}

/** "55 units", "1 unit", "3 entries": the Block's own word when its title is one plural word. */
export function countWords(block: Pick<Block, 'title'>, n: number) {
  const t = block.title.trim();
  const plural = /^[A-Za-z]+s$/.test(t) ? t.toLowerCase() : 'entries';
  const one = plural === 'entries' ? 'entry' : plural.replace(/(ss|sh|ch|x)es$/, '$1').replace(/([^s])s$/, '$1');
  return `${n} ${n === 1 ? one : plural}`;
}

const dated = (at: string | null, rest: string) => clipBytes(at ? `Updated ${shortDate(at)} · ${rest}` : rest, 300);

/** A Block's summary when its intro doesn't make one: what it answers, in a player's words. */
const TYPE_SENTENCE: Partial<Record<Block['type'], (game: string, title: string) => string>> = {
  characters: (g) => `Who's who in ${g}, and how to get them on your side.`,
  items: (g) => `What each one is for in ${g}, and where to get it.`,
  classes: (g) => `What your characters can become in ${g}.`,
  guide: (g) => `How to do it in ${g}, step by step.`,
  checklist: (g) => `What you can still miss in ${g}.`,
  timeline: (g) => `What happens when in ${g}.`,
  collection: (g, t) => `${t} in ${g}, and where to find them.`,
  planner: (g) => `Plan who you’ll take in ${g}, and what they’ll become.`,
};

/** Everything about a shared Block or entry, or null when the link points at nothing. */
export async function getShareInfo(gameId: string, pageId: string, item: string): Promise<ShareInfo | null> {
  const game = await findGame(gameId);
  if (!game) return null;
  const pages = await getApp(gameId);
  const page = pages.find((p) => p.id === pageId);
  const hit = page ? resolveItem(page, item) : null;
  if (!page || !hit) return null;
  const { block, entry } = hit;
  const color = shadeHex(page.tint, game.shade);
  const path = sharePath(gameId, page, block, entry);
  // A Block with no dated entries of its own (a Planner) changes with what it draws from: the Page's
  // entries, or the game's when its Page has none of its own.
  const pageNewest = newest(page.blocks.flatMap((b) => b.entries.map((e) => e.ref?.at))) ?? newest(pages.flatMap((p) => p.blocks.flatMap((b) => b.entries.map((e) => e.ref?.at))));

  if (entry) {
    const routes = Object.fromEntries((game.paths?.options ?? []).map((o) => [o.key, o.label]));
    const facts = shareFacts(block, entry, routes);
    const summary = factsText(facts);
    const updatedAt = entry.ref?.at ?? null;
    return {
      game, page, block, entry, facts, kind: 'entry', shown: shownEntries(block), updatedAt, version: entryVersion(entry), path,
      title: `${entry.name} · ${game.shortTitle}`, summary, description: dated(updatedAt, summary), color,
    };
  }

  if (block.type === 'tierlist') {
    const ranked = page.blocks.find((b) => b.id === block.tierSetup?.ranks) ?? pages.flatMap((p) => p.blocks).find((b) => b.id === block.tierSetup?.ranks);
    const all = tiersOf(block.tierSetup);
    const shown = ranked ? shownEntries(ranked).filter((e) => inLimits(e, block.tierSetup)) : [];
    const data = await getTierData(gameId, block.id);
    const counts = countsByCard(data.rows);
    const community = shown.map((e) => ({ e, c: communityTier(e.ref ? counts.get(e.ref.card) : undefined, all) }));
    const rows: TierRow[] = all.map((tier, index) => ({
      tier, index,
      entries: community.filter((x) => x.c.tier === tier.key).sort((a, b) => Number(b.c.settled) - Number(a.c.settled)).map((x) => ({ entry: x.e, settled: x.c.settled })),
    }));
    const version = tierVersion(counts, data.total);
    // The newest submitted list; until that date can be read, the newest edit among what it ranks.
    const updatedAt = data.stamp ?? newest(shown.map((e) => e.ref?.at)) ?? pageNewest;
    const prefix = updatedAt ? `Updated ${shortDate(updatedAt)} · ` : '';
    const line = data.total ? tierLine(rows.map((r) => ({ label: r.tier.label, names: r.entries.map((x) => x.entry.name) })), data.total, 300 - new TextEncoder().encode(prefix).length) : 'No lists yet. Add yours.';
    return {
      game, page, block, kind: 'tier', shown, tiers: { rows, all, total: data.total, ranked: ranked ?? block }, updatedAt, version, path,
      title: `${block.title} · ${game.shortTitle}`, summary: line, description: clipBytes(prefix + line, 300), color,
    };
  }

  const shown = shownEntries(block);
  const updatedAt = newest(shown.map((e) => e.ref?.at)) ?? pageNewest;
  // The intro's first sentence, unless it's an instruction for the page ("Pick your Flame Lord…").
  const intro = firstSentence(block.intro);
  const sentence = intro && !/^(pick|tap|choose|select|open)\b/i.test(intro) ? intro
    : TYPE_SENTENCE[block.type]?.(game.shortTitle, block.title) ?? `${block.title} in ${game.shortTitle}, built by its players.`;
  const summary = shown.length ? `${clipBytes(sentence, 200)} · ${countWords(block, shown.length)}` : clipBytes(sentence, 240);
  return {
    game, page, block, kind: 'block', shown, updatedAt, version: blockVersion(block), path,
    title: `${block.title} · ${game.shortTitle}`, summary, description: dated(updatedAt, summary), color,
  };
}

/** A readable title from a link's last part ("unit-tiers" → "Unit tiers"), for a card whose Block can't be found. */
export const titleFromSlug = (item: string) => {
  const last = decodeURIComponent(item).split('.').pop() ?? '';
  const words = last.replace(/[-_]+/g, ' ').trim();
  return words ? words[0].toUpperCase() + words.slice(1) : 'Village';
};
