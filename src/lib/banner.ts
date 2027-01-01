import type { Block, Entry, EntryContent, Page } from '../data/pages/types.ts';
import { changesBetween, type Change } from './changes.ts';
import { initials } from './initials.ts';
import { shadeHex, type Shade } from './shades.ts';
import { fieldsOf } from './fields.ts';
import { cleanPin, cleanSpot, FIRST_MAP, mapsOf } from './world-map.ts';
import type { GameSymbol } from './symbol-library.ts';

// The front page's banner (Build 19, docs/home.md): a ghost becomes an entry. Real published Drafts, each drawn as a
// small card that starts as a waiting ghost on the builders' side and crosses into the app. Which Drafts, and which
// part of each to show, is decided here, apart from the page, so the tests can hold it to its rules.

/** The most cards the banner cycles through. */
export const BANNER_MAX = 8;
/** Cards come from entries published within this many hours of the newest one (the last burst, not the clock). */
export const WINDOW_HOURS = 24;
/** Fewer live cards than this, or all from one game, and the fallback set fills in. */
export const MIN_LIVE = 4;

/**
 * The fallback set: real published Drafts, picked by hand for a visible change, no spoilers, across games. Used when
 * the last burst is thin, so the banner never looks empty or shows only one game. Draft ids; each still has to be
 * published, live in the app and spoiler-free to show.
 */
export const FALLBACK_DRAFTS: string[] = [
  'bd0e0564-9631-4779-9a54-ded3c03d5ed9', // Fortune's Weave · Classes · Dragoon: a picture added
  '5b2d250d-d904-4181-80e8-c61ecc982aa3', // Ocarina of Time · Places · Hyrule Castle: its pin placed
  '09551511-55cd-409d-9dcb-9bd29576ebb8', // Fortune's Weave · Classes · Bishop: a picture added
  'b4081c9e-6cd1-4444-a6cc-94051d9df1e4', // Ocarina of Time · Places · Death Mountain Crater: its pin placed
  '599f1553-d467-409e-aa3a-1eaf9447b1df', // Fortune's Weave · Places · Niraga Mine: its pin placed
  '5ef180b9-30d7-4666-bc2e-4ee104463b5b', // Fortune's Weave · Classes · Dancer: a picture added
];

/**
 * The site's highlights video ("What Village does"), a YouTube id, once it exists. Until then the banner shows a
 * framed still of real Blocks with "coming soon" in its place.
 */
export const HIGHLIGHTS_VIDEO_ID: string | null = null;

/** A published entry Draft, as the banner reads it. */
export interface BannerRow {
  id: string;
  gameId: string;
  blockKey: string;
  slug: string;
  decidedAt: string;
  by: { name: string; username?: string };
  /** The version it was written on; none for a new entry. */
  base?: EntryContent;
  /** What went live. */
  result: EntryContent;
  /** "I saw this" checks it had (Looks right votes). */
  seen: number;
}

/** The rows within WINDOW_HOURS of the newest one, newest first. */
export function inWindow<T extends { decidedAt: string }>(rows: T[], hours = WINDOW_HOURS): T[] {
  const dated = rows.filter((r) => Number.isFinite(Date.parse(r.decidedAt)));
  if (!dated.length) return [];
  const newest = Math.max(...dated.map((r) => Date.parse(r.decidedAt)));
  const from = newest - hours * 3600_000;
  return dated.filter((r) => Date.parse(r.decidedAt) >= from).sort((a, b) => b.decidedAt.localeCompare(a.decidedAt));
}

export interface Spot { x: number; y: number }
export interface StatBar { label: string; before: number | null; after: number | null }

/** The one part of an entry a card shows: what changed, as something to watch where it can be. */
export type BannerPart =
  | { kind: 'picture'; label: string; image: string }
  | { kind: 'stats'; label: string; bars: StatBar[]; top: number }
  | { kind: 'symbols'; label: string; before: GameSymbol[]; after: GameSymbol[] }
  | { kind: 'pin'; label: string; picture: string; w: number; h: number; before?: Spot; after: Spot }
  | { kind: 'words'; label: string; after: string };

/** Parts that are something to watch (a picture, bars, symbols, a pin), rather than words. */
export const isVisual = (p: BannerPart) => p.kind !== 'words';

const num = (s?: string) => (s === undefined || s === '' || !Number.isFinite(Number(s)) ? null : Number(s));

/** Which symbols a list of ids names, in order, from the game's set. */
const symbolsIn = (text: string | undefined, set: GameSymbol[]) =>
  (text ?? '').split('\n').map((id) => id.trim()).filter(Boolean).map((id) => set.find((s) => s.id === id)).filter((s): s is GameSymbol => Boolean(s));

/**
 * The part to show for a Draft, picked in this order: a picture added, stats, symbols, a map pin, then a few plain
 * words (the key fact, a short description or a tag). Spoiler sections and long writing are never shown. Null when
 * nothing it changed can be shown in a small card.
 */
export function partOf(base: EntryContent | undefined, result: EntryContent, block: Block, symbols: GameSymbol[] = []): BannerPart | null {
  const changes: Change[] = changesBetween(base, result, block, [], symbols);
  if (!changes.length) return null;
  const has = (k: string) => changes.some((c) => c.key === k);

  if (has('icon') && result.icon && result.icon !== base?.icon) return { kind: 'picture', label: base?.icon ? 'New picture' : 'Picture added', image: result.icon };

  const stats = changes.filter((c) => c.stat && (c.key === 'stats' || c.key.startsWith('chart:')) && num(c.after) !== null);
  if (stats.length) {
    // The chart the first change is in, so the bars read as one chart (Growths, not Growths and Base stats mixed).
    const part = stats[0].key;
    const bars = stats.filter((c) => c.key === part).slice(0, 4).map((c) => ({ label: c.label, before: num(c.before), after: num(c.after) }));
    const top = Math.max(10, ...bars.flatMap((b) => [b.before ?? 0, b.after ?? 0]));
    const chart = part === 'stats' ? 'Stats' : (block.fields?.find((f) => `chart:${f.key}` === part)?.label ?? 'Stats');
    return { kind: 'stats', label: `${chart} filled in`, bars, top };
  }

  const field = fieldsOf(block).find((f) => f.symbols && f.kind === 'list' && !f.off);
  if (field && has(`section:${field.key}`)) {
    const was = symbolsIn(base?.sections.find((s) => s.label === field.key)?.text, symbols);
    const now = symbolsIn(result.sections.find((s) => s.label === field.key)?.text, symbols);
    if (was.length || now.length) {
      const added = now.some((s) => !was.some((w) => w.id === s.id));
      return { kind: 'symbols', label: added ? 'Symbols added' : 'Symbols fixed', before: was, after: now };
    }
  }

  const pin = cleanPin(result.spot), map = mapsOf(block).find((m) => m.id === (pin?.map ?? FIRST_MAP));
  const after = cleanSpot(pin);
  // A straightened map's pins sit on the flat copy, which the card doesn't draw: such pins show as words instead.
  if (has('spot') && map && !map.straight && after) {
    const from = cleanPin(base?.spot), before = from?.map === pin?.map ? cleanSpot(from) : undefined;
    return { kind: 'pin', label: from ? 'Pin moved' : 'Pin placed', picture: map.picture, w: map.w, h: map.h, ...(before ? { before } : {}), after };
  }

  // A few plain words, never a spoiler field's or a long write-up's.
  const fields = fieldsOf(block);
  for (const c of changes) {
    if (!c.after) continue;
    const short = c.after.length <= 90;
    if (c.key === 'stat' && short) return { kind: 'words', label: c.label, after: c.after };
    if (c.key.startsWith('cat:') && short && !fields.find((f) => `cat:${f.key}` === c.key)?.spoiler) return { kind: 'words', label: c.label, after: c.after };
    if (c.key === 'description' && short) return { kind: 'words', label: c.label, after: c.after };
  }
  return null;
}

/** One card in the banner, ready to draw. Plain data, so it passes from the server to the browser. */
export interface BannerCard {
  id: string;
  gameId: string;
  game: string;
  name: string;
  where: string;
  /** The same for the narrow card (the old home on a computer), when all of `where` doesn't fit there. */
  short?: string;
  /** The entry in the app. */
  href: string;
  /** The entry's piece: its picture before this change (the ghost) and after (the entry). */
  look: { color: string; initials: string; symbol?: string; before?: string; after?: string };
  part: BannerPart;
  by: { name: string; username?: string };
  seen: number;
  decidedAt: string;
  fallback?: boolean;
}

/** The letters that fit on one line beside the narrow card's piece, and how many lines there's room for (BannerStage's `CardFace`). */
const LINE = 20, LINES = 2;
/** Whether words wrap into that room, a whole word at a time as the browser does it. */
function fits(words: string): boolean {
  let lines = 1, used = 0;
  for (const w of words.split(' ')) {
    if (w.length > LINE) return false;
    if (used && used + 1 + w.length > LINE) { lines++; used = w.length; } else used += (used ? 1 : 0) + w.length;
  }
  return lines <= LINES;
}
/** Where an entry is, on the narrow card: its Page and Block. When both don't fit, the Block alone, which says more; then the Page. */
export function shortWhere(game: string, page: string, block: string): string {
  const ways = page === block ? [page] : [`${page} · ${block}`, block, page];
  return ways.find((w) => fits(`${game} · ${w}`)) ?? ways.reduce((a, b) => (b.length < a.length ? b : a));
}

/**
 * A published Draft as a banner card, or null when it can't show: its entry isn't in the app now, the entry or what
 * went live is a spoiler, or nothing it changed can be shown small.
 */
export function cardOf(row: BannerRow, game: { id: string; shortTitle: string; shade?: Shade; symbols?: GameSymbol[] }, pages: Page[], opts: {
  symbolOf: (entry: Entry, block: Block) => string | undefined;
  hrefOf: (page: Page, block: Block, entry: Entry) => string;
}): BannerCard | null {
  if (row.gameId !== game.id || row.result.spoiler || row.base?.spoiler) return null;
  for (const page of pages) {
    const block = page.blocks.find((b) => b.id === row.blockKey);
    const entry = block?.entries.find((e) => e.id === row.slug);
    if (!block || !entry) continue;
    if (entry.spoiler || entry.header) return null;
    const part = partOf(row.base, row.result, block, game.symbols ?? []);
    if (!part) return null;
    const image = (c?: EntryContent) => c?.icon || undefined;
    const where = page.title === block.title ? page.title : `${page.title} · ${block.title}`, short = shortWhere(game.shortTitle, page.title, block.title);
    return {
      id: row.id, gameId: game.id, game: game.shortTitle, name: row.result.name || entry.name,
      where, ...(short !== where ? { short } : {}),
      href: opts.hrefOf(page, block, entry),
      look: {
        color: shadeHex(page.tint, game.shade), initials: initials(row.result.name || entry.name),
        ...(opts.symbolOf(entry, block) ? { symbol: opts.symbolOf(entry, block) } : {}),
        ...(image(row.base) ? { before: image(row.base) } : {}), ...(image(row.result) ? { after: image(row.result) } : {}),
      },
      part, by: row.by, seen: row.seen, decidedAt: row.decidedAt,
    };
  }
  return null;
}

/** A small random source, so the pick can be tested; Math.random in the page. */
export type Random = () => number;

function shuffled<T>(list: T[], random: Random): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Games take turns, so two cards in a row are from different games where they can be. */
function interleave(cards: BannerCard[]): BannerCard[] {
  const lanes = new Map<string, BannerCard[]>();
  for (const c of cards) lanes.set(c.gameId, [...(lanes.get(c.gameId) ?? []), c]);
  const out: BannerCard[] = [];
  while (out.length < cards.length) for (const lane of lanes.values()) { const c = lane.shift(); if (c) out.push(c); }
  return out;
}

/**
 * The cards the banner cycles through: at random from the live ones (already inside the window), visual changes
 * first, each entry once, at most `max`. When the live ones are fewer than MIN_LIVE or all from one game, the
 * fallback set fills in (other games first), still within `max`.
 */
export function pickCards(live: BannerCard[], fallback: BannerCard[], { max = BANNER_MAX, random = Math.random }: { max?: number; random?: Random } = {}): BannerCard[] {
  const seen = new Set<string>();
  const once = (c: BannerCard) => { const k = c.href; if (seen.has(k)) return false; seen.add(k); return true; };
  const visualFirst = (list: BannerCard[]) => [...list.filter((c) => isVisual(c.part)), ...list.filter((c) => !isVisual(c.part))];
  const picked = visualFirst(shuffled(live, random)).filter(once).slice(0, max);
  const games = new Set(picked.map((c) => c.gameId));
  if (picked.length < MIN_LIVE || games.size < 2) {
    const room = Math.max(0, max - picked.length);
    const extra = shuffled(fallback, random).filter((c) => !seen.has(c.href));
    const others = extra.filter((c) => !games.has(c.gameId));
    const ordered = [...others, ...extra.filter((c) => games.has(c.gameId))];
    // Enough to reach MIN_LIVE, and at least one other game's card when every live one is from the same game.
    const want = Math.min(room, Math.max(MIN_LIVE - picked.length, others.length ? 2 : 0, picked.length ? 0 : max));
    for (const c of ordered.slice(0, want)) if (once(c)) picked.push({ ...c, fallback: true });
  }
  return interleave(picked);
}
