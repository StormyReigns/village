// The real map of a Places Block (docs/blocks/world.md): a picture Builders choose, and a pin
// for each place. Plain helpers, tested in world-map.test.ts.
//
// Neither the picture nor the pins are checked by the database (moderators write the Block's
// `map` directly, and an entry's content is free-form), so everything that shows them reads
// them through `mapOf` and `spotOf` here.

import type { Block, BlockMap, EntryContent, MapCrop } from '../data/pages/types.ts';
import { isPicturePath } from './guides.ts';

/** Where map pictures live (supabase/migrations/20261110000000_world_map.sql). */
export const MAP_PICTURES = 'map-pictures';

/** How big a map picture is kept, on its longer side. Maps get zoomed into, so bigger than
 *  other pictures (1600), within the bucket's 10 MB. */
export const MAP_MAX_SIDE = 4096;

/** The longest credit line ("Map: Game8", "Drawn by stormyreigns"). */
export const CREDIT_MAX = 80;

const whole = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 1 && n <= 20000;

/** The Block's map picture, if it has a real one: a path to one of our uploads (never a web
 *  address), a sensible size, and a short credit. Anything else counts as no map. */
export function mapOf(block: Pick<Block, 'map'>): BlockMap | null {
  const m = block.map as Partial<BlockMap> | null | undefined;
  if (!m || typeof m !== 'object' || typeof m.picture !== 'string' || !isPicturePath(m.picture)) return null;
  if (!whole(m.w) || !whole(m.h)) return null;
  const credit = typeof m.credit === 'string' ? m.credit.replace(/\s+/g, ' ').trim().slice(0, CREDIT_MAX) : '';
  const crop = cleanCrop(m.crop);
  return { picture: m.picture, w: Math.round(m.w as number), h: Math.round(m.h as number), ...(credit ? { credit } : {}), ...(crop ? { crop } : {}) };
}

// ---------------------------------------------------------------- Framing the map
// A Builder can trim a map picture's edges and turn it a quarter at a time (docs/blocks/world.md,
// "Framing the map"). The picture is kept whole and pins stay in percent of it, so reframing never moves
// a pin on the world: the map shows the framed part, and a pin outside it just doesn't show.

/** The smallest part of a picture that can be shown, in percent of each side. */
export const CROP_MIN = 5;
const TURNS = [90, 180, 270] as const;
const tenth = (n: number) => Math.round(n * 10) / 10;

/** A map's framing, kept sensible: inside the picture, at least CROP_MIN each way, a quarter turn.
 *  The whole picture, not turned, is no framing (undefined). */
export function cleanCrop(c: unknown): MapCrop | undefined {
  if (!c || typeof c !== 'object') return undefined;
  const v = c as Record<string, unknown>;
  const num = (n: unknown, d: number) => (typeof n === 'number' && Number.isFinite(n) ? n : d);
  const x = tenth(Math.min(100 - CROP_MIN, Math.max(0, num(v.x, 0))));
  const y = tenth(Math.min(100 - CROP_MIN, Math.max(0, num(v.y, 0))));
  const w = tenth(Math.min(100 - x, Math.max(CROP_MIN, num(v.w, 100))));
  const h = tenth(Math.min(100 - y, Math.max(CROP_MIN, num(v.h, 100))));
  const turn = TURNS.find((t) => t === v.turn);
  if (!x && !y && w === 100 && h === 100 && !turn) return undefined;
  return { x, y, w, h, ...(turn ? { turn } : {}) };
}

/** The whole picture, as framing. */
const WHOLE: MapCrop = { x: 0, y: 0, w: 100, h: 100 };

/** The size the framed map shows at, in the picture's own pixels. */
export function shownSize(map: Size & { crop?: MapCrop }): Size {
  const c = map.crop ?? WHOLE;
  const w = Math.max(1, Math.round((c.w / 100) * map.w)), h = Math.max(1, Math.round((c.h / 100) * map.h));
  return c.turn === 90 || c.turn === 270 ? { w: h, h: w } : { w, h };
}

type Spot = { x: number; y: number };
/** Turns a point (percent of a box) a quarter turn clockwise `turn` degrees, within the box. */
function turnPoint(p: Spot, turn: number): Spot {
  if (turn === 90) return { x: 100 - p.y, y: p.x };
  if (turn === 180) return { x: 100 - p.x, y: 100 - p.y };
  if (turn === 270) return { x: p.y, y: 100 - p.x };
  return p;
}

/** Where a pin (percent of the picture) shows on the framed map, or null when it's outside the framing. */
export function toShown(s: Spot, crop?: MapCrop): Spot | null {
  if (!crop) return { x: s.x, y: s.y };
  const u = ((s.x - crop.x) / crop.w) * 100, v = ((s.y - crop.y) / crop.h) * 100;
  if (u < -0.05 || u > 100.05 || v < -0.05 || v > 100.05) return null;
  return turnPoint({ x: u, y: v }, crop.turn ?? 0);
}

/** The pin (percent of the picture) under a spot of the framed map. */
export function fromShown(s: Spot, crop?: MapCrop): Spot {
  if (!crop) return { x: s.x, y: s.y };
  const p = turnPoint(s, (360 - (crop.turn ?? 0)) % 360);
  return { x: crop.x + (p.x / 100) * crop.w, y: crop.y + (p.y / 100) * crop.h };
}

/** A box (percent of a picture) as it sits once the picture is turned `turn` degrees clockwise. */
export function turnRect(r: Omit<MapCrop, 'turn'>, turn: number): Omit<MapCrop, 'turn'> {
  if (turn === 90) return { x: 100 - (r.y + r.h), y: r.x, w: r.h, h: r.w };
  if (turn === 180) return { x: 100 - (r.x + r.w), y: 100 - (r.y + r.h), w: r.w, h: r.h };
  if (turn === 270) return { x: r.y, y: 100 - (r.x + r.w), w: r.h, h: r.w };
  return { x: r.x, y: r.y, w: r.w, h: r.h };
}

/** A pin's spot, kept to the picture: two finite numbers, each 0 to 100. Anything else is no pin. */
export function cleanSpot(spot: unknown): { x: number; y: number } | undefined {
  if (!spot || typeof spot !== 'object') return undefined;
  const { x, y } = spot as { x?: unknown; y?: unknown };
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return undefined;
  const keep = (n: number) => Math.round(Math.min(100, Math.max(0, n)) * 10) / 10;
  return { x: keep(x), y: keep(y) };
}

/** Where a place's pin sits, or null when it isn't on the map. */
export const spotOf = (e: Pick<EntryContent, 'spot'>) => cleanSpot(e.spot) ?? null;

/** "What changes" for a pin, in words: null when it didn't move. */
export function spotChange(before: unknown, after: unknown): { before?: string; after?: string } | null {
  const a = cleanSpot(before), b = cleanSpot(after);
  if (!a && !b) return null;
  if (a && b && a.x === b.x && a.y === b.y) return null;
  if (!a) return { after: 'Put on the map' };
  if (!b) return { before: 'On the map', after: 'Taken off the map' };
  return { before: 'On the map', after: 'Moved on the map' };
}

// ---------------------------------------------------------------- Moving and zooming
// The picture is drawn at its own size, then moved (x, y: where its top-left corner sits in the
// frame, in pixels) and scaled. A spot at (sx, sy) percent shows at
//   x + sx / 100 * w * scale,  y + sy / 100 * h * scale.

export interface View { x: number; y: number; scale: number }
export interface Size { w: number; h: number }

/** The scale that shows the whole picture in the frame. */
export const fitScale = (frame: Size, pic: Size) => Math.min(frame.w / pic.w, frame.h / pic.h);

/** The most zoomed in: the picture's own pixels shown three times over, and never less than
 *  four times the fitted size, so small pictures still zoom. */
export const maxScale = (frame: Size, pic: Size) => Math.max(3, fitScale(frame, pic) * 4);

/** The whole picture, centered. */
export function fitView(frame: Size, pic: Size): View {
  const scale = fitScale(frame, pic);
  return { scale, x: (frame.w - pic.w * scale) / 2, y: (frame.h - pic.h * scale) / 2 };
}

/** Keeps the view sensible: zoomed between the fitted size and the most, and the picture never
 *  dragged out of the frame (centered on a side where it's smaller than the frame), give or take
 *  `pad` pixels, so a pin under a button at the edge can be dragged out from under it. */
export function clampView(v: View, frame: Size, pic: Size, pad = 0): View {
  const scale = Math.min(maxScale(frame, pic), Math.max(fitScale(frame, pic), v.scale));
  const along = (pos: number, frameLen: number, len: number) => {
    const mid = (frameLen - len) / 2;
    const lo = Math.min(frameLen - len, mid) - pad, hi = Math.max(0, mid) + pad;
    return Math.min(hi, Math.max(lo, pos));
  };
  return { scale, x: along(v.x, frame.w, pic.w * scale), y: along(v.y, frame.h, pic.h * scale) };
}

/** Zooms by `factor` around a point of the frame (a pinch's middle, the mouse), keeping that
 *  point of the picture under it. */
export function zoomAt(v: View, factor: number, at: { x: number; y: number }, frame: Size, pic: Size, pad = 0): View {
  const scale = Math.min(maxScale(frame, pic), Math.max(fitScale(frame, pic), v.scale * factor));
  const k = scale / v.scale;
  return clampView({ scale, x: at.x - (at.x - v.x) * k, y: at.y - (at.y - v.y) * k }, frame, pic, pad);
}

/** Where a spot shows in the frame, in pixels. */
export const spotToFrame = (s: { x: number; y: number }, v: View, pic: Size) =>
  ({ x: v.x + (s.x / 100) * pic.w * v.scale, y: v.y + (s.y / 100) * pic.h * v.scale });

/** The spot under a point of the frame (a Builder's tap), or undefined when it's off the picture. */
export function frameToSpot(p: { x: number; y: number }, v: View, pic: Size) {
  const x = ((p.x - v.x) / (pic.w * v.scale)) * 100, y = ((p.y - v.y) / (pic.h * v.scale)) * 100;
  return x < 0 || x > 100 || y < 0 || y > 100 ? undefined : cleanSpot({ x, y });
}

/** Centers the view on a spot at a given scale (a link to a pin, "show it on the map"). */
export const centerOn = (s: { x: number; y: number }, scale: number, frame: Size, pic: Size, pad = 0): View =>
  clampView({ scale, x: frame.w / 2 - (s.x / 100) * pic.w * scale, y: frame.h / 2 - (s.y / 100) * pic.h * scale }, frame, pic, pad);

// ---------------------------------------------------------------- Pins that would touch
// Pieces never touch, so pins closer than `gap` pixels on screen become one count ("3"), which
// zooms in on them when tapped.

export interface Pin { id: string; x: number; y: number }
export interface PinGroup { ids: string[]; x: number; y: number }

/** Groups pins (in frame pixels) that sit closer than `gap`, in the order given. A group sits at
 *  the middle of its pins. */
export function groupPins(pins: Pin[], gap: number): PinGroup[] {
  const groups: { ids: string[]; xs: number[]; ys: number[]; x: number; y: number }[] = [];
  for (const p of pins) {
    const near = groups.find((g) => Math.hypot(g.x - p.x, g.y - p.y) < gap);
    if (near) {
      near.ids.push(p.id); near.xs.push(p.x); near.ys.push(p.y);
      near.x = near.xs.reduce((a, b) => a + b, 0) / near.xs.length;
      near.y = near.ys.reduce((a, b) => a + b, 0) / near.ys.length;
    } else groups.push({ ids: [p.id], xs: [p.x], ys: [p.y], x: p.x, y: p.y });
  }
  return groups.map(({ ids, x, y }) => ({ ids, x, y }));
}

// ---------------------------------------------------------------- Groups
// A place's group is a kind of place (Cave, Fort, Town, Shop...), one each, kept as its "Group"
// category, separate from its Region (Matt, 2026-11-09). The map filters by groups, and a group's
// symbol sits inside its pins.

export const GROUP = 'Group';

/** A symbol for a group by its name, for Blocks that haven't chosen one (icon names in Icon.tsx). */
const GROUP_SYMBOLS: [RegExp, string][] = [
  [/cave|cavern|grotto/i, 'Mountain'],
  [/fort|castle|keep|citadel|palace/i, 'Castle'],
  [/mine|quarry/i, 'Pickaxe'],
  [/forest|wood|grove|jungle/i, 'Trees'],
  [/isle|island|beach|coast/i, 'TreePalm'],
  [/shrine|temple|church|chapel|sanctuary/i, 'Landmark'],
  [/town|village|city|capital|hub|settlement/i, 'House'],
  [/shop|store|market|merchant|vendor/i, 'Store'],
  [/inn|tavern|rest/i, 'BedDouble'],
  [/boss|duel|arena/i, 'Swords'],
  [/dungeon|tomb|crypt|catacomb/i, 'Skull'],
  [/camp/i, 'Tent'],
  [/tower|ruin|building/i, 'Building2'],
  [/lighthouse|port|harbou?r|dock/i, 'Lighthouse'],
];

/** The symbol for a group: the Block's own choice, else one from its name, else none. */
export function groupSymbol(group: string | undefined, symbols?: Record<string, string>) {
  if (!group) return undefined;
  return symbols?.[group] ?? GROUP_SYMBOLS.find(([re]) => re.test(group))?.[1];
}

/** The groups among some places, most places first, with "No group" last when some have none. */
export function groupsOf(places: Pick<EntryContent, 'categories'>[]): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const e of places) {
    const g = e.categories[GROUP]?.trim() || '';
    counts.set(g, (counts.get(g) ?? 0) + 1);
  }
  const named = [...counts].filter(([g]) => g).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (!named.length) return [];
  const none = counts.get('') ?? 0;
  return [...named.map(([name, count]) => ({ name, count })), ...(none ? [{ name: '', count: none }] : [])];
}

/** Whether a place shows with these groups picked (none picked: every place). '' is "No group". */
export const inGroups = (e: Pick<EntryContent, 'categories'>, picked: string[]) =>
  !picked.length || picked.includes(e.categories[GROUP]?.trim() || '');
