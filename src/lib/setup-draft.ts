// A Block's setup suggested as a Draft (supabase/migrations/20261127000000_setup_drafts.sql): Set up's
// fields, a Planner's setup, or a map picture, sent by any Builder for votes and published by a moderator.
// This is the Draft's content, and what it changes in plain words for its card ("Renames Kind to Type").

import type { Block, BlockMap, BlockType, FieldDef, StatDef } from '../data/pages/types.ts';
import type { PlanSetup } from './planner.ts';
import { DESCRIPTION, FIELD_KINDS, FROM, fieldsOf } from './fields.ts';
import { RECIPE_PARTS, isRecipes } from './recipes.ts';
import { overText, startsOver } from './starts-over.ts';
import { typeName } from './block-types.ts';
import { viewsOf } from './block-views.ts';
import { MAP_PALETTE } from './world-map.ts';

/** What a setup Draft holds: the setup it suggests, and the Block's setup when it was sent. Publishing
 *  refuses if the Block's setup has changed since, rather than overwrite someone else's. */
export interface SetupContent {
  name: string;
  sections: [];
  categories: Record<string, never>;
  setup: SetupPart;
  before: SetupPart;
}
export interface SetupPart {
  fields?: FieldDef[] | null;
  stats?: StatDef[] | null;
  plan?: PlanSetup | null;
  /** One of its maps: its first, or the one `mapId` names (20270129000000_more_maps.sql). Null with a `mapId` takes that map out. */
  map?: BlockMap | null;
  mapId?: string;
  /** A new type for a Block with nothing in it yet (20261129000000), sent on its own. */
  type?: BlockType | null;
  /** The view the Block opens in (src/lib/block-views.ts): only there when it changes, null for "the Block picks". */
  view?: string | null;
}
export type SetupKind = 'fields' | 'plan' | 'map' | 'type';

/** The Draft's title: "New setup for Units", or "New map for Places". The chat adds "is now in the app." */
export const setupTitle = (blockTitle: string, kind: SetupKind, type?: BlockType | null) =>
  kind === 'type' && type ? `${blockTitle} as ${typeName(type)} Block` : `New ${kind === 'map' ? 'map' : 'setup'} for ${blockTitle}`;

/** A setup Draft's content, with the Block's setup as it is now (exactly as the database has it). */
export function setupContent(block: Pick<Block, 'title' | 'fields' | 'stats' | 'planSetup' | 'map'> & Partial<Pick<Block, 'type' | 'defaultView' | 'maps'>>, setup: SetupPart): SetupContent {
  const kind = kindOf(setup);
  const before: SetupPart = kind === 'fields' ? { fields: block.fields ?? null, stats: block.stats ?? null, ...(setup.view !== undefined ? { view: block.defaultView ?? null } : {}) }
    : kind === 'plan' ? { plan: block.planSetup ?? null } : kind === 'type' ? { type: block.type ?? null } : { map: storedMap(block, setup.mapId) };
  const called = setup.map?.name ?? before.map?.name;
  return { name: setup.mapId && called ? (setup.map ? `New map for ${block.title}: ${called}` : `${block.title} without ${called}`) : setupTitle(block.title, kind, setup.type), sections: [], categories: {}, setup, before };
}

/** One of a Block's maps exactly as the database has it, or null when it isn't there. */
export const storedMap = (block: Partial<Pick<Block, 'map' | 'maps'>>, id?: string): BlockMap | null =>
  (id ? (Array.isArray(block.maps) ? block.maps : []).find((m) => m?.id === id) : block.map) ?? null;

export const kindOf = (s: SetupPart): SetupKind => (s.type !== undefined ? 'type' : s.map !== undefined ? 'map' : s.plan !== undefined ? 'plan' : 'fields');

/** A Draft's content as a setup, or null when it isn't one. */
export function setupOf(content: unknown): SetupContent | null {
  const c = content as Partial<SetupContent> | null;
  if (!c || typeof c !== 'object' || !c.setup || typeof c.setup !== 'object') return null;
  const s = c.setup;
  if (!Array.isArray(s.fields) && !(s.plan && typeof s.plan === 'object') && !(s.map && typeof s.map === 'object') && !(s.map === null && typeof s.mapId === 'string') && typeof s.type !== 'string') return null;
  return { ...(c as SetupContent), before: c.before && typeof c.before === 'object' ? c.before : {} };
}

const kindWord = (k: FieldDef['kind']) => (FIELD_KINDS.find((x) => x.kind === k)?.label ?? k).toLowerCase();
const statNames = (s?: StatDef[] | null) => (s ?? []).map((d) => d.label).join(', ');
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * What a setup changes, one line each, in the order a Builder would read them. `block` is the Block as it
 * is now (its type decides its usual fields when it has none of its own); `name` names other Blocks.
 */
export function setupChanges(block: Pick<Block, 'type' | 'fields' | 'stats' | 'planSetup' | 'map' | 'defaultView'>, setup: SetupPart, name: (blockKey: string) => string = (k) => k): string[] {
  const out: string[] = [];
  if (setup.type) out.push(`Makes it ${typeName(setup.type)} Block${block.type && block.type !== setup.type ? ` (it was ${typeName(block.type)})` : ''}. Set it up once it's in`);
  if (setup.view !== undefined && (block.defaultView ?? '') !== (setup.view ?? '')) {
    const view = viewsOf({ type: block.type, fields: setup.fields ?? block.fields, stats: setup.stats ?? block.stats }).find((v) => v.id === setup.view)?.label ?? setup.view;
    out.push(setup.view ? `Opens as ${view}` : 'No default view: it opens the way the app picks');
  }
  if (Array.isArray(setup.fields)) {
    const was = fieldsOf(block);
    const now = setup.fields.filter((f) => !f.key.startsWith(FROM));
    // An other side's row (what links here): whether a Checklist counts who's left of it.
    for (const f of setup.fields.filter((x) => x.key.startsWith(FROM))) {
      const b = (block.fields ?? []).find((x) => x.key === f.key);
      if ((b?.left ?? '') !== (f.left ?? '')) out.push(f.left ? `Counts ${f.label} on each row: "1 of 2 ${f.left}"` : `Stops counting ${f.label} on each row`);
      if (f.left && (b?.leftChip ?? '') !== (f.leftChip ?? '')) out.push(`Calls that filter "${f.leftChip || `Still some ${f.left}`}"`);
    }
    // A Checklist that starts over: said as one thing, in words.
    const [old, over] = [startsOver(block), startsOver({ type: block.type, fields: setup.fields })];
    if (!same(old, over)) out.push(over ? `The list starts over ${overText(over)}` : 'The list no longer starts over');
    // A Checklist's recipe look, and which field is which part of one.
    const recipes = isRecipes({ type: block.type, fields: setup.fields });
    if (isRecipes(block) !== recipes) out.push(recipes ? 'Shows each entry as a recipe: a picture, what it needs and what it gives' : 'Shows each entry as a line to tick again');
    if (recipes) for (const { part, name: called } of RECIPE_PARTS) {
      const of = (fs?: FieldDef[] | null) => fs?.find((f) => f.part === part), f = of(setup.fields);
      if (of(block.fields)?.key !== f?.key) out.push(f ? `${called}: ${f.label}` : `${called}: nothing`);
    }
    const said = (fs?: FieldDef[] | null) => fs?.find((f) => f.key === DESCRIPTION)?.ticked ?? '';
    if (recipes && said(block.fields) !== said(setup.fields)) out.push(`Says "${said(setup.fields) || 'made'}" for what's ticked`);
    const byKey = new Map(was.map((f) => [f.key, f]));
    for (const f of now) {
      const b = byKey.get(f.key);
      if (!b) { out.push(`Adds ${f.label} (${kindWord(f.kind)}${f.full ? ', as wide as the card' : ''})${f.off ? ', switched off' : ''}`); continue; }
      if (b.label !== f.label) out.push(`Renames ${b.label} to ${f.label}`);
      if (b.kind !== f.kind) out.push(`${f.label} becomes ${kindWord(f.kind)}`);
      if (Boolean(b.off) !== Boolean(f.off)) out.push(`${f.off ? 'Switches off' : 'Switches on'} ${f.label}`);
      if (Boolean(b.spoiler) !== Boolean(f.spoiler)) out.push(f.spoiler ? `${f.label} is now a spoiler` : `${f.label} is no longer a spoiler`);
      if (Boolean(b.full) !== Boolean(f.full)) out.push(`Shows ${f.kind === 'picture' ? f.label : `the pictures in ${f.label}`} ${f.full ? 'as wide as the card' : 'small'}`);
      if (Boolean(b.many) !== Boolean(f.many)) out.push(f.many ? `${f.label} can have more than one` : `${f.label} goes back to one each`);
      if (Boolean(b.tile) !== Boolean(f.tile)) out.push(f.tile ? `Shows ${f.label} on tiles` : `Takes ${f.label} off tiles`);
      if (Boolean(b.beside) !== Boolean(f.beside)) out.push(f.beside ? `Moves ${f.label} beside the name` : `Moves ${f.label} back from beside the name`);
      if (Boolean(b.group) !== Boolean(f.group)) out.push(f.group ? `Groups the list by ${f.label}` : `Stops grouping the list by ${f.label}`);
      if (f.group && (b.board ?? '') !== (f.board ?? '')) out.push(`Shows the list as a board ${f.board === 'always' ? 'always' : f.board === 'never' ? 'never' : 'when it is long'}`);
      if (f.group && (b.ticked ?? '') !== (f.ticked ?? '')) out.push(`Says "${f.ticked || 'found'}" for what's ticked`);
      if (Boolean(b.count) !== Boolean(f.count)) out.push(f.count ? `Counts by ${f.label} at the top of the board` : `Stops counting by ${f.label}`);
      const names = (cs?: FieldDef['choices']) => (cs ?? []).map((c) => c.name).join('|');
      if (names(b.choices) !== names(f.choices)) out.push(f.choices?.length ? `Choices for ${f.label}: ${f.choices.map((c) => c.name).join(', ')}` : `Removes the list of choices for ${f.label}`);
      else for (const c of f.choices ?? []) {
        const old = (b.choices ?? []).find((x) => x.name === c.name);
        if (!same(old?.rewards, c.rewards)) out.push(c.rewards?.length ? `Rewards for ${c.name}: ${c.rewards.map((r) => `${r.at} ${r.what}`).join(', ')}` : `Removes the rewards for ${c.name}`);
        if ((old?.every ?? 0) !== (c.every ?? 0) || (old?.makes ?? '') !== (c.makes ?? '')) out.push(c.every ? `Every ${c.every} ${c.name} make one ${c.makes}` : `${c.name} no longer comes in sets`);
        if ((old?.about ?? '') !== (c.about ?? '')) out.push(`Changes the info for ${c.name}`);
        if ((old?.symbol ?? '') !== (c.symbol ?? '')) out.push(c.symbol ? `Gives ${c.name} the ${c.symbol} symbol` : `Takes the symbol off ${c.name}`);
        if (!same(old?.also, c.also)) out.push(c.also?.length ? `${c.name} counts as ${c.also.join(' and ')} when filtering` : `${c.name} no longer counts as another choice`);
      }
      if (Boolean(b.filter) !== Boolean(f.filter)) out.push(f.filter ? `Players can filter by ${f.label}` : `Players can no longer filter by ${f.label}`);
      if (!same(b.to, f.to) && f.to) out.push(`${f.label} links to ${name(f.to)}`);
      if (Boolean(b.named) !== Boolean(f.named)) out.push(f.named ? `${f.label} says its name before the value` : `${f.label} shows only the value`);
      if (!same(b.shows, f.shows)) out.push(f.shows ? `Tapping a value of ${f.label} also shows ${name(f.shows.block)} with it` : `Tapping a value of ${f.label} no longer shows another Block`);
      if (!same(b.pairs, f.pairs)) out.push(f.pairs ? `Cards list who shares the most ${f.label}, called "${f.pairs.label}"${f.pairs.same ? `, only with the same ${now.find((x) => x.key === f.pairs!.same)?.label ?? f.pairs.same}` : ''}${f.pairs.most ? `, and players can put up to ${f.pairs.most} together` : ''}` : `Cards no longer list who shares the most ${f.label}`);
      if (f.kind === 'chart' && f.key !== '@stats' && statNames(b.stats) !== statNames(f.stats)) out.push(`${f.label}: ${statNames(f.stats) || 'no stats'}`);
      if (!same(b.options, f.options) && f.options) out.push(`${f.label}: ${f.options[0]} or ${f.options[1]}`);
    }
    for (const b of was) if (!now.some((f) => f.key === b.key)) out.push(`Removes ${b.label}`);
    const order = (list: FieldDef[], keep: Set<string>) => list.filter((f) => keep.has(f.key)).map((f) => f.key).join('\n');
    const both = new Set(now.filter((f) => byKey.has(f.key)).map((f) => f.key));
    if (order(was, both) !== order(now, both)) out.push('Puts the fields in a new order');
    if (statNames(block.stats) !== statNames(setup.stats)) out.push(`Stats: ${statNames(setup.stats) || 'none'}`);
  }
  if (setup.plan) {
    const b: Partial<PlanSetup> = block.planSetup ?? {};
    const p = setup.plan;
    if (p.roster && b.roster !== p.roster) out.push(`The party comes from ${name(p.roster)}`);
    if ((b.size ?? 0) !== (p.size ?? 0)) out.push(p.size ? `A party holds ${p.size} at most` : 'No limit on party size');
    if ((b.classes ?? '') !== (p.classes ?? '')) out.push(p.classes ? `Class steps come from ${name(p.classes)}` : 'No class steps');
    if (!same(b.unlock ?? [], p.unlock ?? [])) out.push('Changes which fields say how to get a unit');
    const slots = (s?: PlanSetup['slots']) => new Map((s ?? []).map((x) => [x.key, x]));
    const was = slots(b.slots), now = slots(p.slots);
    for (const [k, x] of now) {
      const w = was.get(k);
      if (!w) out.push(`Adds the gear slot ${x.label} (from ${name(x.from)})`);
      else if (!same(w, x)) out.push(`Changes the gear slot ${x.label}`);
    }
    for (const [k, w] of was) if (!now.has(k)) out.push(`Removes the gear slot ${w.label}`);
  }
  if (setup.map === null && setup.mapId) out.push(`Takes out the map “${block.map?.name ?? 'that was there'}”`);
  if (setup.map) {
    const [old, called] = [block.map?.name, setup.map.name];
    if (setup.mapId && !block.map) out.push(`Adds the map “${called}” beside the ones it has`);
    else {
      if ((old ?? '') !== (called ?? '')) out.push(!called ? `The map “${old}” goes back to its Block's name` : old ? `Renames the map “${old}” to “${called}”` : `Names this map “${called}”`);
      if (block.map?.picture !== setup.map.picture) out.push(block.map ? 'A new map picture' : 'Adds a map picture');
    }
    // Straightening: by its corners (a new flat copy of the same corners is the same straightening).
    const corners = (m?: BlockMap | null) => JSON.stringify(m?.straight ? [m.straight.corners, Math.round((m.straight.w / m.straight.h) * 100)] : null);
    if (corners(block.map) !== corners(setup.map)) out.push(!setup.map.straight ? 'No longer straightened' : block.map?.straight ? 'Straightens the map differently' : 'Straightens the map');
    if (JSON.stringify(block.map?.crop ?? null) !== JSON.stringify(setup.map.crop ?? null)) out.push(setup.map.crop ? 'Map framing' : 'Shows the whole map picture');
    if ((block.map?.credit ?? '') !== (setup.map.credit ?? '')) out.push(setup.map.credit ? `Credit: ${setup.map.credit}` : 'No credit');
    // Labels and zones, each by its name.
    const wasL = new Map((block.map?.labels ?? []).map((l) => [l.id, l])), nowL = setup.map.labels ?? [];
    for (const l of nowL) {
      const b = wasL.get(l.id);
      if (!b) { out.push(`Adds the label “${l.text}”`); continue; }
      if (b.text !== l.text) out.push(`Renames the label “${b.text}” to “${l.text}”`);
      else if (!same({ ...b, text: 0 }, { ...l, text: 0 })) out.push(`Changes the label “${l.text}”`);
    }
    for (const [id, l] of wasL) if (!nowL.some((x) => x.id === id)) out.push(`Removes the label “${l.text}”`);
    const wasZ = new Map((block.map?.zones ?? []).map((z) => [z.id, z])), nowZ = setup.map.zones ?? [];
    for (const z of nowZ) {
      const b = wasZ.get(z.id);
      if (!b) { out.push(`Adds the zone “${z.name}”`); continue; }
      if (b.name !== z.name) out.push(`Renames the zone “${b.name}” to “${z.name}”`);
      if (!same(b.points, z.points)) out.push(`Redraws the zone “${z.name}”`);
      if (!same(b.link, z.link)) out.push(z.link ? `Links the zone “${z.name}” to an entry` : `Unlinks the zone “${z.name}”`);
      if ((b.color ?? '') !== (z.color ?? '')) out.push(`Recolors the zone “${z.name}”`);
    }
    for (const [id, z] of wasZ) if (!nowZ.some((x) => x.id === id)) out.push(`Removes the zone “${z.name}”`);
    if (!same(block.map?.pinStyle, setup.map.pinStyle)) {
      const p = setup.map.pinStyle;
      out.push(p ? `Pin look: ${[p.color ? MAP_PALETTE[p.color]?.name : 'Yellow', p.size === 's' ? 'small' : p.size === 'l' ? 'large' : 'medium'].join(', ')}` : 'Pins back to yellow, medium');
    }
  }
  return out;
}
