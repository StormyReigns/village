// The real map of a Places Block (docs/blocks/world.md): a picture Builders choose, and a pin
// for each place. Plain helpers, tested in world-map.test.ts.
//
// Neither the picture nor the pins are checked by the database (moderators write the Block's
// `map` directly, and an entry's content is free-form), so everything that shows them reads
// them through `mapOf` and `spotOf` here.

import type { Block, BlockMap, EntryContent, MapColor, MapCrop, MapLabel, MapLink, MapPinStyle, MapSpot, MapStraight, MapZone, PinSpot } from '../data/pages/types.ts';
import { isPicturePath } from './guides.ts';

/** Where map pictures live (supabase/migrations/20261110000000_world_map.sql). */
export const MAP_PICTURES = 'map-pictures';

/** How big a map picture is kept, on its longer side. Maps get zoomed into, so bigger than
 *  other pictures (1600), within the bucket's 10 MB. */
export const MAP_MAX_SIDE = 4096;

/** The longest credit line ("Map: Game8", "Drawn by stormyreigns"). */
export const CREDIT_MAX = 80;
/** The longest name of a map, and how many maps a Block has at most (20270129000000_more_maps.sql). */
export const MAP_NAME_MAX = 40, MAPS_MAX = 8;

const whole = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 1 && n <= 20000;

/** The Block's map picture, if it has a real one: a path to one of our uploads (never a web
 *  address), a sensible size, and a short credit. Anything else counts as no map. */
export const mapOf = (block: Pick<Block, 'map'>): BlockMap | null => cleanMap(block.map);

function cleanMap(v: unknown): BlockMap | null {
  const m = v as Partial<BlockMap> | null | undefined;
  if (!m || typeof m !== 'object' || typeof m.picture !== 'string' || !isPicturePath(m.picture)) return null;
  if (!whole(m.w) || !whole(m.h)) return null;
  const credit = typeof m.credit === 'string' ? m.credit.replace(/\s+/g, ' ').trim().slice(0, CREDIT_MAX) : '';
  const name = cleanMapName(m.name);
  const crop = cleanCrop(m.crop);
  const straight = cleanStraight(m.straight);
  const labels = cleanLabels(m.labels);
  const zones = cleanZones(m.zones);
  const pinStyle = cleanPinStyle(m.pinStyle);
  return {
    picture: m.picture, w: Math.round(m.w as number), h: Math.round(m.h as number), ...(name ? { name } : {}), ...(credit ? { credit } : {}),
    ...(straight ? { straight } : {}), ...(crop ? { crop } : {}), ...(labels.length ? { labels } : {}), ...(zones.length ? { zones } : {}),
    ...(pinStyle ? { pinStyle } : {}),
  };
}

/** A map's name, tidied. */
export const cleanMapName = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, MAP_NAME_MAX).trim() : '');

// ---------------------------------------------------------------- Several maps
// A Block can have more maps after its first (docs/blocks/world.md, "Several maps"): a cave under the town. The first has no id, which is
// what a pin that names no map means, so no pin ever had to move.

/** The first map's id. */
export const FIRST_MAP = '';
/** One of a Block's maps, with the name it goes by. */
export type NamedMap = BlockMap & { id: string; name: string };
const MAP_ID = /^[a-z0-9-]{1,40}$/;

/** A Block's maps in the order they show, or none while its first has no picture. */
export function mapsOf(block: Pick<Block, 'map' | 'maps' | 'title'>): NamedMap[] {
  const first = mapOf(block);
  if (!first) return [];
  const seen = new Set<string>([FIRST_MAP]), rest = Array.isArray(block.maps) ? block.maps : [];
  return [{ ...first, id: FIRST_MAP, name: first.name ?? block.title }, ...rest.flatMap((v): NamedMap[] => {
    const m = cleanMap(v), id = (v as { id?: unknown } | null)?.id;
    if (!m?.name || typeof id !== 'string' || !MAP_ID.test(id) || seen.has(id)) return [];
    seen.add(id);
    return [{ ...m, id, name: m.name }];
  })].slice(0, MAPS_MAX);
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

/** The size the framed map shows at, in the picture's own pixels (the straightened copy's, when there is one). */
export function shownSize(map: Size & { crop?: MapCrop; straight?: Pick<MapStraight, 'w' | 'h'> }): Size {
  const c = map.crop ?? WHOLE;
  const base = map.straight ?? map;
  const w = Math.max(1, Math.round((c.w / 100) * base.w)), h = Math.max(1, Math.round((c.h / 100) * base.h));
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

/** A pin as an entry keeps it: its spot, and its map when that isn't the first. */
export function cleanPin(v: unknown): PinSpot | undefined {
  const s = cleanSpot(v), map = (v as { map?: unknown } | null)?.map;
  return s && (typeof map === 'string' && MAP_ID.test(map) ? { ...s, map } : s);
}

/** Where a place's pin sits, or null when it isn't on the map. */
export const spotOf = (e: Pick<EntryContent, 'spot'>) => cleanPin(e.spot) ?? null;
/** Which of these maps a place is on: null when it has no pin, or its map is gone. */
export function mapIdOf(maps: Pick<NamedMap, 'id'>[], e: Pick<EntryContent, 'spot'>): string | null {
  const s = spotOf(e), id = s?.map ?? FIRST_MAP;
  return s && maps.some((m) => m.id === id) ? id : null;
}

/** "What changes" for a pin, in words: null when it didn't move. */
export function spotChange(before: unknown, after: unknown): { before?: string; after?: string } | null {
  const a = cleanPin(before), b = cleanPin(after);
  if (!a && !b) return null;
  if (a && b && a.x === b.x && a.y === b.y && a.map === b.map) return null;
  if (!a) return { after: 'Put on the map' };
  if (!b) return { before: 'On the map', after: 'Taken off the map' };
  return { before: 'On the map', after: a.map === b.map ? 'Moved on the map' : 'Moved to another map' };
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

// ---------------------------------------------------------------- Straightening
// A map photographed lying on a table narrows as it goes away from the camera. A Builder drags four
// handles onto the map's own corners, and the four-sided shape between them is made flat, a rectangle
// (a perspective transform, or homography). The flat copy is saved beside the original (made once, in the
// browser, by src/lib/straighten.ts), so every screen, share picture and "Copy as image" shows an ordinary
// picture. Pins, labels and zones stay in percent of the original upload and go through the same math, so
// moving a corner later never moves them off their places. Order: straighten, then trim, then turn.

type M3 = [number, number, number, number, number, number, number, number, number];

/** The transform from the unit square (0..1 each way) onto a four-sided shape (top left, top right, bottom
 *  right, bottom left). Heckbert's square-to-quad mapping. */
export function squareToQuad(q: readonly MapSpot[]): M3 {
  const [p0, p1, p2, p3] = q;
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = den ? (dx3 * dy2 - dx2 * dy3) / den : 0, h = den ? (dx1 * dy3 - dx3 * dy1) / den : 0;
  return [p1.x - p0.x + g * p1.x, p3.x - p0.x + h * p3.x, p0.x, p1.y - p0.y + g * p1.y, p3.y - p0.y + h * p3.y, p0.y, g, h, 1];
}

/** Applies a transform to a point; null when the point lies past the horizon (no sensible place). */
export function applyM(m: M3, x: number, y: number): MapSpot | null {
  const w = m[6] * x + m[7] * y + m[8];
  if (!(w > 1e-9)) return null;
  return { x: (m[0] * x + m[1] * y + m[2]) / w, y: (m[3] * x + m[4] * y + m[5]) / w };
}

/** The inverse transform. */
export function invertM(m: M3): M3 {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C || 1e-12;
  const k = 1 / det;
  return [A * k, -(b * i - c * h) * k, (b * f - c * e) * k, B * k, (a * i - c * g) * k, -(a * f - c * d) * k, C * k, -(a * h - b * g) * k, (a * e - b * d) * k];
}

/** Whether four corners make a sensible shape to flatten: each turn the same way (convex, not twisted) and
 *  not too small. */
export function goodQuad(q: readonly MapSpot[]): boolean {
  if (q.length !== 4 || q.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return false;
  let sign = 0, area = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < 1e-6) return false;
    if (sign && Math.sign(cross) !== sign) return false;
    sign = Math.sign(cross);
    area += a.x * b.y - b.x * a.y;
  }
  return sign > 0 && Math.abs(area / 2) >= 25; // at least 25 square percent (a fortieth of the picture)
}

/** The corners when nothing is straightened: the picture's own. */
export const WHOLE_CORNERS: [MapSpot, MapSpot, MapSpot, MapSpot] = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];

/** The two ways between the original upload and its flat copy, both in percent. */
export interface Straightener { toFlat: (p: MapSpot) => MapSpot | null; toOrig: (p: MapSpot) => MapSpot }
const straighteners = new Map<string, Straightener>();
export function straightener(corners: readonly MapSpot[]): Straightener {
  const key = corners.map((p) => `${p.x},${p.y}`).join(';');
  let s = straighteners.get(key);
  if (!s) {
    const m = squareToQuad(corners), inv = invertM(m);
    s = {
      toOrig: (p) => applyM(m, p.x / 100, p.y / 100) ?? { x: -1, y: -1 },
      toFlat: (p) => { const u = applyM(inv, p.x, p.y); return u ? { x: u.x * 100, y: u.y * 100 } : null; },
    };
    if (straighteners.size > 50) straighteners.clear();
    straighteners.set(key, s);
  }
  return s;
}

/**
 * How wide the map really is for its height, guessed from where its corners are on a photo of size w × h.
 * Zhang and He's whiteboard method: it works out the camera's focal length from the four corners (taking the
 * middle of the photo as where the camera points), then the rectangle's true sides. When the photo is taken
 * straight on (no slant to work from) it falls back to the average lengths of the sides.
 */
export function guessRatio(corners: readonly MapSpot[], w: number, h: number): number {
  const px = corners.map((p) => [((p.x - 50) / 100) * w, ((p.y - 50) / 100) * h, 1] as const);
  const [m1, m2, m4, m3] = px; // top left, top right, bottom right, bottom left (the paper's names)
  const cross = (a: readonly number[], b: readonly number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const c14 = cross(m1, m4);
  const k2 = dot(c14, m3) / dot(cross(m2, m4), m3);
  const k3 = dot(c14, m2) / dot(cross(m3, m4), m2);
  const n2 = [k2 * m2[0] - m1[0], k2 * m2[1] - m1[1], k2 * m2[2] - m1[2]];
  const n3 = [k3 * m3[0] - m1[0], k3 * m3[1] - m1[1], k3 * m3[2] - m1[2]];
  const len = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(((a.x - b.x) / 100) * w, ((a.y - b.y) / 100) * h);
  const simple = (len(corners[0], corners[1]) + len(corners[3], corners[2])) / ((len(corners[0], corners[3]) + len(corners[1], corners[2])) || 1);
  const f2 = -(n2[0] * n3[0] + n2[1] * n3[1]) / (n2[2] * n3[2]);
  let r = simple;
  if (Number.isFinite(f2) && f2 > 0 && Math.abs(n2[2]) > 1e-9 && Math.abs(n3[2]) > 1e-9) {
    const q2 = (n2[0] ** 2 + n2[1] ** 2) / f2 + n2[2] ** 2, q3 = (n3[0] ** 2 + n3[1] ** 2) / f2 + n3[2] ** 2;
    const est = Math.sqrt(q2 / q3);
    // A guess far from the plain one means the corners are nearly straight on, where the method is unsteady.
    if (Number.isFinite(est) && est > simple / 3 && est < simple * 3) r = est;
  }
  return clampRatio(r);
}

export const RATIO_MIN = 0.2, RATIO_MAX = 5;
export const clampRatio = (r: number) => Math.round(Math.min(RATIO_MAX, Math.max(RATIO_MIN, Number.isFinite(r) ? r : 1)) * 1000) / 1000;

/** The flat copy's size: the ratio chosen, its longer side about as long as the map is on the photo, at most `max`. */
export function flatSize(corners: readonly MapSpot[], w: number, h: number, ratio: number, max: number): Size {
  const len = (a: MapSpot, b: MapSpot) => Math.hypot(((a.x - b.x) / 100) * w, ((a.y - b.y) / 100) * h);
  const longest = Math.max(len(corners[0], corners[1]), len(corners[3], corners[2]), len(corners[0], corners[3]), len(corners[1], corners[2]));
  const side = Math.min(max, Math.max(64, Math.round(longest)));
  return ratio >= 1 ? { w: side, h: Math.max(1, Math.round(side / ratio)) } : { w: Math.max(1, Math.round(side * ratio)), h: side };
}

/** Straightening, kept sensible: four corners inside the picture making a proper shape, one of our uploads
 *  for the flat copy, and its size. Anything else is no straightening. */
export function cleanStraight(v: unknown): MapStraight | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const s = v as Partial<MapStraight>;
  if (!Array.isArray(s.corners) || s.corners.length !== 4 || typeof s.picture !== 'string' || !isPicturePath(s.picture)) return undefined;
  if (!whole(s.w) || !whole(s.h)) return undefined;
  const corners = s.corners.map((p) => cleanSpot(p));
  if (corners.some((p) => !p) || !goodQuad(corners as MapSpot[])) return undefined;
  return { corners: corners as MapStraight['corners'], picture: s.picture, w: Math.round(s.w as number), h: Math.round(s.h as number) };
}

/** The picture a map shows: the flat copy when it's straightened, else the upload. */
export const basePicture = (m: Pick<BlockMap, 'picture' | 'w' | 'h' | 'straight'>) =>
  m.straight ? { picture: m.straight.picture, w: m.straight.w, h: m.straight.h } : { picture: m.picture, w: m.w, h: m.h };

/** Where a spot of the original upload shows on the map as it shows (straightened, trimmed, turned), in percent,
 *  or null when it's outside. */
export function onMap(p: MapSpot, m: Pick<BlockMap, 'crop' | 'straight'>): MapSpot | null {
  const flat = m.straight ? straightener(m.straight.corners).toFlat(p) : p;
  return flat ? toShown(flat, m.crop) : null;
}

/** The spot of the original upload under a spot of the map as it shows. */
export function offMap(s: MapSpot, m: Pick<BlockMap, 'crop' | 'straight'>): MapSpot {
  const flat = fromShown(s, m.crop);
  return m.straight ? straightener(m.straight.corners).toOrig(flat) : flat;
}

// ---------------------------------------------------------------- Labels and zones
// Two layers over the picture, set up by Builders with the map (MapSetup): labels are words at a spot (region
// names, landmarks, notes), zones are named areas with an outline. Both keep their spots in percent of the
// original upload, like pins.

/** The map palette (Matt, 2026-12-13: "a basic yellow and red aren't really there"): plain, strong colors that read
 *  on a map picture, fixed in every skin. */
export const MAP_PALETTE: Record<MapColor, { name: string; hex: string; light?: true }> = {
  red: { name: 'Red', hex: '#e5383b' }, orange: { name: 'Orange', hex: '#f77f00' }, yellow: { name: 'Yellow', hex: '#ffd60a', light: true },
  green: { name: 'Green', hex: '#2b9348' }, teal: { name: 'Teal', hex: '#0f9d9a' }, blue: { name: 'Blue', hex: '#1e6fd9' },
  purple: { name: 'Purple', hex: '#7b2cbf' }, pink: { name: 'Pink', hex: '#e0559a' }, brown: { name: 'Brown', hex: '#8d5524' },
  gray: { name: 'Gray', hex: '#6c757d' }, black: { name: 'Black', hex: '#15171c' }, white: { name: 'White', hex: '#ffffff', light: true },
};
export const MAP_COLORS = Object.keys(MAP_PALETTE) as MapColor[];
/** The first labels and zones (2026-12-13) used ink, white and the Page colors: each is read as its nearest new color. */
const OLD_COLORS: Record<string, MapColor> = { ink: 'black', paper: 'white', berry: 'red', sun: 'yellow', plum: 'purple', sky: 'blue', leaf: 'green', indigo: 'purple', slate: 'gray' };
/** The color itself, as a hex. */
export const mapColor = (c: MapColor | undefined, fallback: MapColor = 'black') => MAP_PALETTE[c ?? fallback]?.hex ?? MAP_PALETTE[fallback].hex;
/** Light colors get dark edges and halos, the rest white ones, so they read on any picture. */
export const isLightColor = (c: MapColor | undefined) => Boolean(c && MAP_PALETTE[c]?.light);

export const LABEL_MAX = 60, LABELS_MAX = 200, ZONES_MAX = 60, ZONE_POINTS_MAX = 300;
export const LABEL_SIZES: { size: MapLabel['size']; name: string; px: number }[] = [
  { size: 'xs', name: 'Tiny', px: 10 }, { size: 's', name: 'Small', px: 12 }, { size: 'm', name: 'Medium', px: 15 },
  { size: 'l', name: 'Large', px: 20 }, { size: 'xl', name: 'Huge', px: 28 },
];
/** Label fonts: never the skin's, so a label looks the same to every player and in the editor. All four are loaded
 *  on every page (src/app/layout.tsx), except Classic, which every device has. */
export const LABEL_FONTS: { font: NonNullable<MapLabel['font']>; name: string; family: string; weight: number }[] = [
  { font: 'classic', name: 'Classic', family: "Georgia, 'Times New Roman', serif", weight: 700 },
  { font: 'clean', name: 'Clean', family: 'var(--font-rubik), system-ui, sans-serif', weight: 800 },
  { font: 'fantasy', name: 'Fantasy', family: "var(--font-fantasy), Georgia, serif", weight: 700 },
  { font: 'pixel', name: 'Pixel', family: 'var(--font-pixel), monospace', weight: 600 },
];
export const LABEL_EFFECTS: { effect: NonNullable<MapLabel['effect']>; name: string }[] = [
  { effect: 'outline', name: 'Outline' }, { effect: 'shadow', name: 'Shadow' }, { effect: 'glow', name: 'Glow' }, { effect: 'none', name: 'Plain' },
];
/** How a label is drawn: its font, size, color and effect, as CSS. `k` grows it with the map's zoom. */
export function labelStyle(l: Pick<MapLabel, 'size' | 'color' | 'font' | 'effect' | 'caps'>, k = 1) {
  const px = (LABEL_SIZES.find((s) => s.size === l.size)?.px ?? 15) * k;
  const f = LABEL_FONTS.find((x) => x.font === (l.font ?? 'classic')) ?? LABEL_FONTS[0];
  const light = isLightColor(l.color);
  const edge = light ? 'rgb(21 23 28 / .92)' : 'rgb(255 255 255 / .95)';
  const r = Math.max(1, px / 10);
  const effect = l.effect ?? 'outline';
  const shadow = effect === 'outline'
    ? [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, -r], [r, -r], [-r, r]].map(([a, b]) => `${a.toFixed(1)}px ${b.toFixed(1)}px 0 ${edge}`).join(', ')
    : effect === 'shadow' ? `${(r * 1.2).toFixed(1)}px ${(r * 1.6).toFixed(1)}px ${(r * 2).toFixed(1)}px rgb(0 0 0 / .75)`
    : effect === 'glow' ? `0 0 ${(r * 3).toFixed(1)}px ${edge}, 0 0 ${(r * 6).toFixed(1)}px ${edge}, 0 0 ${(r * 1.5).toFixed(1)}px ${edge}`
    : 'none';
  return {
    fontFamily: f.family, fontWeight: f.weight, fontSize: px, lineHeight: 1, color: mapColor(l.color),
    textShadow: shadow, letterSpacing: l.caps ? '0.08em' : '0.01em', textTransform: l.caps ? 'uppercase' : 'none',
    fontStyle: 'normal', fontVariant: 'normal',
  } as const;
}

/** Pins: a color and a size for the whole map. */
export const PIN_SIZES: { size: NonNullable<MapPinStyle['size']>; name: string; px: number }[] = [
  { size: 's', name: 'Small', px: 26 }, { size: 'm', name: 'Medium', px: 32 }, { size: 'l', name: 'Large', px: 40 },
];
/** A map's pin look, kept sensible: none when it's the usual yellow at medium. */
export function cleanPinStyle(v: unknown): MapPinStyle | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const color = colorOf(o.color);
  const size = o.size === 's' || o.size === 'l' ? o.size : undefined;
  if ((!color || color === 'yellow') && !size) return undefined;
  return { ...(color && color !== 'yellow' ? { color } : {}), ...(size ? { size } : {}) };
}
const ID = /^[a-z0-9-]{1,40}$/;
const KEY = /^[A-Za-z0-9_.-]{1,120}$/;
const words = (t: unknown) => (typeof t === 'string' ? t.replace(/\s+/g, ' ').trim().slice(0, LABEL_MAX) : '');
// Own keys only, so a name like 'constructor' or 'toString' is never taken for a color.
const colorOf = (c: unknown): MapColor | undefined => (typeof c !== 'string' ? undefined : Object.hasOwn(MAP_PALETTE, c) ? (c as MapColor) : Object.hasOwn(OLD_COLORS, c) ? OLD_COLORS[c] : undefined);

/** A short id for a new label or zone. */
export const newMapId = (kind: 'l' | 'z' | 'm') => `${kind}-${Math.random().toString(36).slice(2, 10)}`;

/** Labels, kept sensible (the database does the same when a Builder's Draft is published). */
export function cleanLabels(v: unknown): MapLabel[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  return v.slice(0, LABELS_MAX).flatMap((l): MapLabel[] => {
    if (!l || typeof l !== 'object') return [];
    const o = l as Record<string, unknown>;
    const id = typeof o.id === 'string' && ID.test(o.id) && !seen.has(o.id) ? o.id : '';
    const text = words(o.text), at = cleanSpot(o);
    if (!id || !text || !at) return [];
    seen.add(id);
    const size = LABEL_SIZES.some((s) => s.size === o.size) ? (o.size as MapLabel['size']) : 'm';
    const angle = typeof o.angle === 'number' && Number.isFinite(o.angle) ? Math.round(Math.min(180, Math.max(-180, o.angle))) : 0;
    const color = colorOf(o.color);
    const font = LABEL_FONTS.some((f) => f.font === o.font) ? (o.font as MapLabel['font']) : undefined;
    const effect = LABEL_EFFECTS.some((f) => f.effect === o.effect) && o.effect !== 'outline' ? (o.effect as MapLabel['effect']) : undefined;
    return [{ id, text, ...at, size, ...(angle ? { angle } : {}), ...(color ? { color } : {}), ...(font ? { font } : {}), ...(effect ? { effect } : {}), ...(o.caps === true ? { caps: true } : {}) }];
  });
}

/** Zones, kept sensible: a name, 3 to 300 points, a color, and a link to an entry. */
export function cleanZones(v: unknown): MapZone[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  return v.slice(0, ZONES_MAX).flatMap((z): MapZone[] => {
    if (!z || typeof z !== 'object') return [];
    const o = z as Record<string, unknown>;
    const id = typeof o.id === 'string' && ID.test(o.id) && !seen.has(o.id) ? o.id : '';
    const name = words(o.name);
    const points = Array.isArray(o.points) ? o.points.slice(0, ZONE_POINTS_MAX).flatMap((p) => { const c = cleanSpot(p); return c ? [c] : []; }) : [];
    if (!id || !name || points.length < 3) return [];
    seen.add(id);
    const color = colorOf(o.color);
    const l = o.link as Partial<MapLink> | undefined;
    const link = l && typeof l === 'object' && [l.page, l.block, l.entry].every((k) => typeof k === 'string' && KEY.test(k)) ? { page: l.page!, block: l.block!, entry: l.entry! } : undefined;
    return [{ id, name, points, ...(color ? { color } : {}), ...(link ? { link } : {}) }];
  });
}

/** Whether a spot is inside a zone (both in percent of the original upload). */
export function inZone(p: MapSpot, zone: Pick<MapZone, 'points'>): boolean {
  const pts = zone.points;
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** A zone's area in square percent (to pick the smallest of zones that overlap). */
export function zoneArea(zone: Pick<MapZone, 'points'>): number {
  let a = 0;
  const pts = zone.points;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += pts[j].x * pts[i].y - pts[i].x * pts[j].y;
  return Math.abs(a / 2);
}

/** Like onMap, but a spot outside the framing still gets a place (past the edge), so a zone that runs off
 *  the trimmed map keeps its shape. Null only past the horizon of a straightened map. */
export function onMapLoose(p: MapSpot, m: Pick<BlockMap, 'crop' | 'straight'>): MapSpot | null {
  const flat = m.straight ? straightener(m.straight.corners).toFlat(p) : p;
  if (!flat) return null;
  const c = m.crop;
  if (!c) return flat;
  const u = ((flat.x - c.x) / c.w) * 100, v = ((flat.y - c.y) / c.h) * 100;
  const t = c.turn ?? 0;
  return t === 90 ? { x: 100 - v, y: u } : t === 180 ? { x: 100 - u, y: 100 - v } : t === 270 ? { x: v, y: 100 - u } : { x: u, y: v };
}
