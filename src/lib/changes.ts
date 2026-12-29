import type { Block, EntryContent, Route } from '@/data/pages/types';
import { DESCRIPTION, STATS, allStatDefs, fieldsOf } from './fields.ts';
import { isList, isWalkthrough, parseSteps, parseWriteup, sectionWords, stepWords, walkWords } from './guides.ts';
import { spotChange } from './world-map.ts';
import { wikiFixOf } from './wiki.ts';
import type { GameSymbol } from './symbol-library.ts';
import { tagText } from './tags.ts';
import { cleanOwn, formatTime } from './videos.ts';

// What a Draft changes compared with the entry on Stable, field by field, in words.
// Moved here from the Workshop (Build 14, 2026-12-20) so the app's ghost view and the tests can use it.

/**
 * One change. `key` names the part the way the entry form and the card's pencils do (docs/ghost-drafts-map.md):
 * `name`, `icon` (picture and its framing), `stat` (a Collection's key fact), `stats` or `chart:<key>` (a chart,
 * with `stat` naming the number), `order`, `spot` (a map pin), `description`, `cat:<key>`, `section:<key>` (with
 * `route` when it's one route's version), `routes` (which routes it appears on), `wiki`, `videos` (a guide's own), `spoiler`, `flag`.
 * The label and words are what the Workshop shows.
 */
export interface Change { key: string; label: string; before?: string; after?: string; stat?: string; route?: Route }

/** A route as the app lists it. */
export interface RouteName { key: Route; label: string }

/** The part a stat belongs to: the first chart's stats have plain keys, another chart's start with its key and a dot. */
export const statPart = (statKey: string) => (statKey.includes('.') ? `chart:${statKey.split('.')[0]}` : 'stats');
/** The part a field shows on a card, in the same words (CharacterCard and GuideCard place marks by it). */
export const fieldPart = (f: { key: string; kind: string }) =>
  f.key === DESCRIPTION ? 'description'
    : f.kind === 'tag' || f.kind === 'playable' ? `cat:${f.key}`
    : f.kind === 'chart' ? (f.key === STATS ? 'stats' : `chart:${f.key}`)
    : `section:${f.key}`;

/** `symbols`: the game's set, so a symbols field reads as names ("Fire, Effective vs flying"), not ids. */
export function changesBetween(before: EntryContent | undefined, after: EntryContent, block: Pick<Block, 'statName' | 'stats'> & Partial<Pick<Block, 'fields' | 'type'>>, routes: RouteName[], symbols: GameSymbol[] = []): Change[] {
  const out: Change[] = [];
  const add = (key: string, label: string, a?: string, b?: string, extra?: Pick<Change, 'stat' | 'route'>) => {
    const x = (a ?? '').trim(), y = (b ?? '').trim();
    if (x !== y) out.push({ key, label, before: x || undefined, after: y || undefined, ...extra });
  };
  const routeNames = (rs?: Route[]) => (rs?.length ? rs.map((r) => routes.find((o) => o.key === r)?.label ?? r).join(', ') : 'Every route');

  add('name', 'Name', before?.name, after.name);
  if ((before?.icon ?? '') !== (after.icon ?? '')) out.push({ key: 'icon', label: 'Picture', before: before?.icon ? 'A picture' : undefined, after: after.icon ? (before?.icon ? 'A new picture' : 'A picture') : undefined });
  // The same picture, framed differently (src/lib/framing.ts).
  else if (after.icon && JSON.stringify(before?.iconFrame ?? null) !== JSON.stringify(after.iconFrame ?? null)) {
    const say = (f?: { fit: string }) => (!f ? 'Centered' : f.fit === 'contain' ? 'Whole picture, fitted' : 'Framed');
    out.push({ key: 'icon', label: 'Picture framing', before: say(before?.iconFrame), after: say(after.iconFrame) });
  }
  add('stat', block.statName ?? 'Key fact', before?.stat, after.stat);
  // Characters and Items can have several charts (Base stats, Growths), each with its own stats.
  const charted = block.type === 'characters' || block.type === 'items' || block.type === 'classes';
  for (const d of charted ? allStatDefs(block) : block.stats ?? []) {
    add(charted ? statPart(d.key) : 'stats', d.label, before?.stats?.[d.key]?.toString(), after.stats?.[d.key]?.toString(), { stat: d.key });
  }
  add('order', 'Order', before?.order?.toString(), after.order?.toString());
  // A place's pin on the map, in words (docs/blocks/world.md).
  const pin = spotChange(before?.spot, after.spot);
  if (pin) out.push({ key: 'spot', label: 'Pin', ...pin });
  const fields = charted || block.type === 'guide' ? fieldsOf(block) : block.fields ?? [];
  add('description', fields.find((f) => f.key === DESCRIPTION)?.label ?? 'Description', before?.description, after.description);
  // A guide's steps in words, numbered, with their spoiler and picture marks spelled out. A
  // write-up's sections in words, with a spoiler section's words and picture kept out.
  const words = (label: string, t?: string) => {
    const field = fields.find((f) => f.key === label);
    const kind = field?.kind;
    if (!t) return t;
    if (field?.symbols) return t.split('\n').map((id) => id.trim()).filter(Boolean).map((id) => symbols.find((x) => x.id === id)?.name ?? id).join(', ');
    if (kind === 'picture') return 'A picture';
    if (kind === 'steps' && isWalkthrough(t)) return walkWords(t);
    if (kind === 'steps') return parseSteps(t).map((x, i) => `${isList(t) ? '•' : `${i + 1}.`} ${stepWords(x)}`).join('\n');
    if (kind === 'writeup') return parseWriteup(t).map((s) => (s.spoiler ? `(spoiler) ${s.heading || 'A section'}: covered here, tap it in the preview to read` : sectionWords(s))).join('\n');
    return t;
  };
  for (const k of new Set([...Object.keys(before?.categories ?? {}), ...Object.keys(after.categories)])) {
    add(`cat:${k}`, k, tagText(before?.categories?.[k]), tagText(after.categories[k]));
  }
  for (const label of new Set([...(before?.sections ?? []).map((s) => s.label), ...after.sections.map((s) => s.label)])) {
    const name = fields.find((f) => f.key === label)?.label ?? label;
    const was = before?.sections.find((s) => s.label === label)?.text, now = after.sections.find((s) => s.label === label)?.text;
    const [wb, wa] = [words(label, was), words(label, now)];
    // Only covered words changed: still a change (so it can be sent), without showing them.
    if ((was ?? '').trim() !== (now ?? '').trim() && (wb ?? '').trim() === (wa ?? '').trim()) out.push({ key: `section:${label}`, label: name, before: wb, after: fields.find((f) => f.key === label)?.kind === 'picture' ? 'A new picture' : `${wa} (changed)` });
    else add(`section:${label}`, name, wb, wa);
  }
  if (routeNames(before?.routes) !== routeNames(after.routes)) out.push({ key: 'routes', label: 'Appears on', before: before ? routeNames(before.routes) : undefined, after: routeNames(after.routes) });
  for (const r of routes) {
    const a = before?.perRoute?.[r.key] ?? [], b = after.perRoute?.[r.key] ?? [];
    for (const label of new Set([...a.map((s) => s.label), ...b.map((s) => s.label)])) {
      add(`section:${label}`, `${label} as ${r.label}`, a.find((s) => s.label === label)?.text, b.find((s) => s.label === label)?.text, { route: r.key });
    }
  }
  // Its wiki page (docs/blocks/wiki-links.md): the usual one found from the name, another page, or none.
  const wikiWords = (w: unknown) => { const f = wikiFixOf(w); return f === false ? 'No link' : f ?? 'The usual page'; };
  if (wikiWords(before?.wiki) !== wikiWords(after.wiki)) out.push({ key: 'wiki', label: 'Wiki page', before: before ? wikiWords(before.wiki) : undefined, after: wikiWords(after.wiki) });
  // A guide's own videos, in order, as links anyone can open to check.
  const films = (c?: EntryContent) => cleanOwn(c?.videos)?.map((v, i) => `${i + 1}. youtu.be/${v.id}${v.start ? ` from ${formatTime(v.start)}` : ''}`).join('\n');
  add('videos', 'Videos', films(before), films(after));
  if (Boolean(before?.spoiler) !== Boolean(after.spoiler)) out.push({ key: 'spoiler', label: 'Spoiler', before: before ? (before.spoiler ? 'Yes' : 'No') : undefined, after: after.spoiler ? 'Yes' : 'No' });
  if ((before?.flag ?? '') !== (after.flag ?? '')) out.push({ key: 'flag', label: 'Confirmed', before: before ? (before.flag ? 'Not yet' : 'Yes') : undefined, after: after.flag ? 'Not yet' : 'Yes' });
  return out;
}
