// What each entry in a Block still needs, for the Workshop's "In the app" lists (docs/workshop.md).
// Solid pieces are entries that are filled in; split outlines are ones that still need something, the
// brand's "solid = built, split outline = not built yet". A row that needs something says what.
//
// "Every field filled" would make nothing complete: some fields are rare by nature (most items aren't
// crafted, a guide has Steps or a Write-up, not both). So a field counts when it's one of its Block
// type's core fields, or when most of the Block's entries already have it.

import type { Block, BlockType, EntryContent, FieldDef } from '../data/pages/types.ts';
import { DESCRIPTION, FROM, STATS, byFields, chartDefs, entriesOf, hasValue, isCategory, shownFields } from './fields.ts';
import { STEPS, WRITEUP } from './guides.ts';

/** Each type's core fields. Every group is one need; any field in it meets it. Matched by key or name. */
const CORE: Partial<Record<BlockType, string[][]>> = {
  characters: [[DESCRIPTION], ['How to recruit', 'Recruit']],
  items: [['What it does'], ['Where to get it']],
  classes: [['How to unlock', 'How to get it'], ['Exam needs', 'Requirements']],
  guide: [[DESCRIPTION], [STEPS, WRITEUP]],
};

/** A field most entries have counts too, once there are enough entries to tell. */
const COMMON_SHARE = 0.6;
const ENOUGH = 5;

const fits = (f: FieldDef, name: string) => f.key.toLowerCase() === name.toLowerCase() || f.label.toLowerCase() === name.toLowerCase();
const filled = (e: EntryContent, f: FieldDef) => hasValue({ ...e, sections: e.sections ?? [], categories: e.categories ?? {} }, f);

/** A need: the fields that meet it, and what to call it ("Steps or Write-up"). */
interface Need { fields: FieldDef[]; label: string }

/** What an entry in this Block needs to count as filled in. */
export function needsFor(block: Pick<Block, 'type' | 'fields' | 'stats' | 'entries'>): Need[] {
  if (!byFields(block)) return [];
  const shown = shownFields(block).filter((f) => f.kind !== 'tier' && !f.key.startsWith(FROM));
  const needs: Need[] = [];
  for (const group of CORE[block.type] ?? []) {
    const fields = shown.filter((f) => group.some((n) => fits(f, n)));
    if (fields.length) needs.push({ fields, label: fields.map((f) => f.label).join(' or ') });
  }
  const entries = entriesOf(block);
  if (entries.length >= ENOUGH) {
    for (const f of shown) {
      if (needs.some((n) => n.fields.includes(f))) continue;
      if (entries.filter((e) => filled(e, f)).length / entries.length >= COMMON_SHARE) needs.push({ fields: [f], label: f.label });
    }
  }
  return needs;
}

/**
 * What one entry is missing, by name ([] when it's filled in). Blocks laid out by fields use their needs;
 * a Checklist or Timeline needs a description, and a Collection a description or any section.
 */
export function missingOf(block: Pick<Block, 'type' | 'fields' | 'stats' | 'entries'>, needs: Need[], e: EntryContent): string[] {
  if (byFields(block)) return needs.filter((n) => !n.fields.some((f) => filled(e, f))).map((n) => n.label);
  const described = Boolean(e.description?.trim());
  if (block.type === 'checklist' || block.type === 'timeline') return described ? [] : ['A description'];
  if (block.type === 'collection') return described || (e.sections ?? []).some((s) => s.text.trim()) ? [] : ['A description'];
  return [];
}

/** The entry form's name for the part of the form a field is typed in (EntryForm, CharacterInputs). */
export function formPart(f: FieldDef): string {
  if (f.kind === 'chart') return f.key === STATS ? 'stats' : `chart:${f.key}`;
  if (f.key === DESCRIPTION) return 'description';
  return isCategory(f) ? `cat:${f.key}` : `section:${f.key}`;
}

/**
 * The parts an entry's own card opens for editing (docs/blocks/ghosts.md, "Editing on the card"): what it has, and every Picture
 * field the Block shows, filled or not, since a picture can't be typed anywhere else and an empty one is a single button. `has`: the
 * entry, and any unsent work on it. The rest waits under "More fields", by name (foldedFields).
 */
export function cardParts(block: Pick<Block, 'type' | 'fields'>, has: EntryContent[]): Set<string> {
  return new Set(shownFields(block).filter((f) => f.kind === 'picture' || has.some((c) => hasValue(c, f))).map(formPart));
}

/** The names of the fields still folded, in the card's order: only ones the form really has a box for. */
export function foldedFields(block: Pick<Block, 'type' | 'fields' | 'stats'>, open: (part: string) => boolean): string[] {
  const fields = shownFields(block), body = (f: FieldDef) => block.type === 'guide' && (f.kind === 'steps' || f.kind === 'writeup');
  // A guide is written one way: with its Steps open there's no Write-up to find.
  const written = fields.some((f) => body(f) && open(formPart(f)));
  return [...new Set(fields.filter((f) => !open(formPart(f)) && f.kind !== 'tier' && !(f.kind === 'chart' && !chartDefs(block, f).length) && !(written && body(f))).map((f) => f.label))];
}

/**
 * Every entry's missing fields, by entry id, and how many are filled in. Header cards aren't counted.
 * `gaps` are the form parts of everything missing, in the card's order, so "Needs How to recruit" opens
 * the form right there with the rest folded away (the 2026-12-10 and 12-11 reviews).
 */
export function completeness(block: Pick<Block, 'type' | 'fields' | 'stats' | 'entries'>) {
  // In the card's order (the Block's fields as set up), so "Needs ..." and the form both list what's
  // missing in the order it shows on the card.
  const order = new Map(shownFields(block).map((f, i) => [f.key, i]));
  const at = (n: Need) => order.get(n.fields[0].key) ?? 0;
  const needs = needsFor(block).sort((a, b) => at(a) - at(b));
  const missing = new Map<string, string[]>();
  const gaps = new Map<string, string[]>();
  let done = 0;
  const entries = entriesOf(block) as (EntryContent & { id: string })[];
  for (const e of entries) {
    const m = missingOf(block, needs, e);
    missing.set(e.id, m);
    if (!m.length) { done++; continue; }
    // Each need not met, by the first field that would meet it ("Steps or Write-up": Steps).
    const open = byFields(block)
      ? needs.filter((n) => !n.fields.some((f) => filled(e, f))).map((n) => formPart(n.fields[0]))
      : ['description'];
    gaps.set(e.id, open);
  }
  return { done, total: entries.length, missing, gaps };
}

/** The entry form shows up front the fields a Block's entries usually fill: about a third of them or more. */
export const USUAL_SHARE = 1 / 3;

/**
 * The parts of a new entry's form to show up front (Build 4, 2026-12-19): the fields this Block's entries usually
 * fill, as form parts (formPart). The rest wait under "More". null: show everything (fewer than 5 entries to tell
 * from). Name and picture always show and aren't listed here.
 */
export function usualParts(block: Pick<Block, 'type' | 'fields' | 'stats' | 'filters' | 'entries' | 'statName'>, fieldForm: boolean): Set<string> | null {
  const entries = entriesOf(block) as EntryContent[];
  if (entries.length < ENOUGH) return null;
  const usual = (has: (e: EntryContent) => boolean) => entries.filter(has).length / entries.length >= USUAL_SHARE - 1e-9;
  const out = new Set<string>();
  if (fieldForm) {
    for (const f of shownFields(block)) if (f.kind !== 'tier' && usual((e) => filled(e, f))) out.add(formPart(f));
    return out;
  }
  if (block.stats?.length && usual((e) => Object.keys(e.stats ?? {}).length > 0)) out.add('stats');
  if (usual((e) => Boolean(e.stat?.trim()))) out.add('stat');
  if (usual((e) => Boolean(e.description?.trim()))) out.add('description');
  for (const k of block.filters ?? []) if (usual((e) => Boolean(e.categories?.[k]?.trim()))) out.add(`cat:${k}`);
  return out;
}

/** "4 of 9 filled": how many of the form's fields this entry has, of those it could have. */
export function filledCount(block: Pick<Block, 'type' | 'fields' | 'stats' | 'filters'>, fieldForm: boolean, c: EntryContent) {
  if (fieldForm) {
    const fs = shownFields(block).filter((f) => f.kind !== 'tier');
    return { filled: fs.filter((f) => filled(c, f)).length, of: fs.length };
  }
  const parts = [
    ...(block.stats?.length ? [Object.keys(c.stats ?? {}).length > 0] : []),
    Boolean(c.description?.trim()),
    ...(block.filters ?? []).map((k) => Boolean(c.categories?.[k]?.trim())),
  ];
  return { filled: parts.filter(Boolean).length, of: parts.length };
}

/** How filled in a whole game is: the Workshop's "78 of 148 filled in". */
export const filledIn = (pages: { blocks: Block[] }[]) => pages.flatMap((p) => p.blocks).map(completeness)
  .reduce((a, c) => ({ done: a.done + c.done, total: a.total + c.total }), { done: 0, total: 0 });
