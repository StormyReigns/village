// The key facts of a shared entry (docs/blocks/discord.md), in one place: the share card picture,
// Discord's embed and the preview text all draw from this, so a link gives the answer without a
// visit. It works from the Block's own field setup (src/lib/fields.ts), so a new kind of Block gets
// a good card by default; a short recipe per Block type only says what comes first and what a
// field is called on a share ("Time of arrival" becomes "Joins" for a character).

import type { Block, BlockType, Entry, FieldDef } from '../data/pages/types.ts';
import { DESCRIPTION, STATS, TIER, fieldsOf, valueOf } from './fields.ts';
import { LIST_NAME, STEPS, TIP, WALK_NAME, WRITEUP, isList, isWalkthrough, parseSteps, parseWalkthrough, parseWriteup, sectionName, walkCount } from './guides.ts';
import { plainTextRefs } from './text-refs.ts';
import { statAbbr } from './stats.ts';
import { tagText, tagsOf } from './tags.ts';

/** One answer: a label and its lines ("Recruit": "Cai: Support 2, Renown 7", one route per line). */
export interface ShareField { label: string; lines: string[] }

export interface ShareFacts {
  /** One short line under the name: what it is ("Clan leader", "D-rank Sword"). */
  line: string;
  /** The answers, most useful first. */
  fields: ShareField[];
  /** The entry's numbers, compact ("Stat growths": HP 30, STR 35...). */
  stats?: { label: string; items: { short: string; value: number }[] };
  /** A guide's numbered steps and tip. */
  steps?: string[];
  tip?: string;
  /** Text-first entries (a guide's write-up, a question) that read best across the whole width. */
  wide?: boolean;
}

type Match = (f: FieldDef) => boolean;

interface Recipe {
  /** Fields that go first, in this order; the rest follow in the Block's own order. */
  first?: Match[];
  /** What a field is called on a share, when the Block's own label says less. */
  rename?: { match: Match; label: string }[];
  /** A description that's really a time ("Appears around 5/29.") is shown as this field, when nothing else says when. */
  timing?: string;
}

const named = (re: RegExp): Match => (f) => re.test(`${f.key} ${f.label}`);
const kind = (k: FieldDef['kind']): Match => (f) => f.kind === k;

/** What comes first for each kind of Block. A type without one shows its fields in the Block's order. */
export const SHARE_RECIPES: Partial<Record<BlockType, Recipe>> = {
  // "How do I get them on my side?" first, then when and where they turn up.
  characters: {
    first: [named(/recruit|unlock|how to get/i), kind('when'), kind('place')],
    rename: [{ match: kind('when'), label: 'Joins' }, { match: named(/recruit/i), label: 'Recruit' }],
    timing: 'Joins',
  },
  // "Where do I get it?" first.
  items: { first: [named(/where|get it|found|sold|drop/i), kind('place'), named(/made from/i)] },
  // "What does it take?" first.
  classes: { first: [named(/exam|requires|unlock|license|how to/i)] },
  checklist: { first: [kind('when'), kind('place')] },
  timeline: { first: [kind('when'), kind('place')] },
};

const TIMING = /^(appears|joins|arrives|available|shows up|from|after|before|around|chapter|ch\.?\s*\d)|\b\d{1,2}\/\d{1,2}\b/i;
const flat = (s: string) => s.replace(/\s*\n\s*/g, ' ').trim();
const linesOf = (s: string) => s.split('\n').map((l) => l.trim().replace(/^[-•*]\s*/, '')).filter(Boolean);

/** An entry's key facts, for sharing. Spoilers (the entry, or a spoiler field) stay hidden. */
export function shareFacts(block: Block, entry: Entry, routeNames: Record<string, string> = {}): ShareFacts {
  if (entry.spoiler) return { line: 'Spoiler', fields: [{ label: 'Spoiler', lines: ['Open it in the app to read.'] }] };
  const tip = entry.sections.find((s) => s.label === TIP)?.text.trim();

  // Guides: the steps, or a write-up's sections.
  const steps = block.type === 'guide' ? entry.sections.find((s) => s.label === STEPS) : undefined;
  if (steps) {
    const line = entry.description ? flat(entry.description) : '';
    // A walkthrough is too long to say: its sections, each with how many steps it has.
    const sections = isWalkthrough(steps.text) ? parseWalkthrough(steps.text) : [];
    if (sections.length > 1 || sections[0]?.heading) {
      return { line, wide: true, fields: [{ label: `${WALK_NAME} · ${walkCount(sections)}`, lines: sections.map((s, i) => `${sectionName(s, i)}: ${s.steps.length} step${s.steps.length === 1 ? '' : 's'}`) }] };
    }
    const lines = parseSteps(steps.text).map((x) => (x.spoiler ? 'A spoiler: open it in the app to read' : plainTextRefs(x.text) || 'See the picture in the app'));
    // A list isn't numbered.
    if (isList(steps.text)) return { line, wide: true, fields: [{ label: LIST_NAME, lines }, ...(tip ? [{ label: 'Tip', lines: [tip] }] : [])] };
    return { line, fields: [], tip, steps: lines };
  }
  const writeup = block.type === 'guide' ? entry.sections.find((s) => s.label === WRITEUP) : undefined;
  if (writeup) {
    return {
      line: entry.description ? flat(entry.description) : '', tip, wide: true,
      fields: parseWriteup(writeup.text).map((s) => (s.spoiler ? { label: 'Spoiler', lines: ['Open it in the app to read.'] } : { label: s.heading || 'Guide', lines: [flat(plainTextRefs(s.text)) || 'See the picture in the app.'] })),
    };
  }

  const recipe = SHARE_RECIPES[block.type] ?? {};
  const cats = entry.categories;
  const about = entry.description?.trim() ?? '';

  // The line: its tags ("Clan leader"), or a weapon's rank and type ("D-rank Sword").
  // A Block that never set up its fields gets its type's common ones, all counted as on: it never chose.
  const fields = block.fields?.length ? fieldsOf(block) : fieldsOf(block).map((f) => ({ ...f, off: false }));
  // Its own tag fields, or every tag when it never set fields up.
  const tagKeys = block.fields?.length ? fields.filter((f) => !f.off && !f.spoiler && f.kind === 'tag').map((f) => f.key) : [];
  const weapon = cats.Rank && cats['Weapon type'] ? `${cats.Rank.trim()}-rank ${cats['Weapon type'].trim()}` : '';
  const tags = Object.entries(cats).filter(([k, v]) => v && k !== v && (!weapon || (k !== 'Rank' && k !== 'Weapon type')) && (!tagKeys.length || tagKeys.includes(k)) && !fields.some((f) => f.key === k && f.spoiler));
  const line = [weapon, ...tags.map(([, v]) => tagText(v))].filter(Boolean).join(' · ');

  // A question ("Who is the masked knight?"): what's known is the answer, across the whole width.
  if (entry.name.trim().endsWith('?') && about) return { line, wide: true, fields: [{ label: 'What we know so far', lines: [flat(about)] }] };

  // The answers, from the Block's own fields: text everywhere, then one line per route.
  const answerFields = fields.filter((f) => !f.off && !f.spoiler && !['tag', 'playable', 'yesno', 'tier', 'chart', 'picture'].includes(f.kind) && f.key !== DESCRIPTION && f.key !== TIER);
  const order = (f: FieldDef) => { const i = (recipe.first ?? []).findIndex((m) => m(f)); return i < 0 ? 99 : i; };
  answerFields.sort((a, b) => order(a) - order(b));
  const routeName = (r: string) => routeNames[r] ?? r[0].toUpperCase() + r.slice(1);
  const out: ShareField[] = [];
  // Every field the Block defines counts as handled, so one switched off or made a spoiler never comes back below.
  const seen = new Set<string>(fields.map((f) => f.key));
  for (const f of answerFields) {
    seen.add(f.key);
    const v = valueOf(entry, f);
    const lines = [...(v.text ? linesOf(v.text) : []), ...v.byRoute.map(([r, t]) => `${routeName(r)}: ${flat(t)}`)];
    if (lines.length) out.push({ label: recipe.rename?.find((x) => x.match(f))?.label ?? f.label, lines });
  }
  // Anything written before the Block had fields for it (or that its setup leaves out) still shows.
  const extra = new Map<string, string[]>();
  for (const s of entry.sections) if (!seen.has(s.label) && s.label !== TIP && s.text.trim()) extra.set(s.label, [...(extra.get(s.label) ?? []), ...linesOf(s.text)]);
  for (const [r, ss] of Object.entries(entry.perRoute ?? {})) {
    for (const s of ss ?? []) if (!seen.has(s.label) && s.text.trim()) extra.set(s.label, [...(extra.get(s.label) ?? []), `${routeName(r)}: ${flat(s.text)}`]);
  }
  for (const [label, lines] of extra) out.push({ label, lines });
  // A key fact ("Lv 12") that isn't just its type again.
  if (entry.stat && !Object.values(cats).includes(entry.stat)) out.unshift({ label: block.statName ?? 'Key fact', lines: [entry.stat] });

  // The description: a time ("Appears around 5/29.") when nothing else says when; else who or what it is.
  if (about) {
    const timing = recipe.timing && TIMING.test(about) && !out.some((f) => f.label === recipe.timing);
    if (timing) out.splice(Math.min(1, out.length), 0, { label: recipe.timing!, lines: [flat(about)] });
    else out.push({ label: 'About', lines: [flat(about)] });
  }
  if (tip) out.push({ label: 'Tip', lines: [flat(tip)] });

  // The numbers, labeled as the Block labels its chart ("Stat Growths").
  // Shown as the app shows them, unless the Block switched its chart off or made it a spoiler.
  const chart = fields.find((f) => f.key === STATS);
  const items = (chart && (chart.off || chart.spoiler) ? [] : block.stats ?? []).flatMap((d) => (typeof entry.stats?.[d.key] === 'number' ? [{ short: statAbbr(d.label), value: entry.stats[d.key] }] : []));
  const stats = items.length ? { label: chart?.label ?? block.statName ?? 'Stats', items } : undefined;

  return { line, fields: out, stats };
}

/** The facts as one plain line, for the text under a link's title: "Clan leader · Recruit: Cai: Support 2...; Leda: ... · HP 30 · STR 35". */
export function factsText(f: ShareFacts): string {
  if (f.steps) return [f.line, f.steps.map((s, i) => `${i + 1}. ${s.replace(/[.!]$/, '')}.`).join(' '), f.tip && `Tip: ${f.tip}`].filter(Boolean).join(' ');
  return [
    f.line,
    ...f.fields.filter((x) => x.label !== 'Tip').map((x) => (x.label === 'Guide' || x.label === 'About' ? x.lines.join(' ') : `${x.label}: ${x.lines.join('; ')}`)),
    f.stats?.items.map((s) => `${s.short} ${s.value}`).join(' · '),
  ].filter(Boolean).join(' · ');
}

// ---------------------------------------------------------------------------- Blocks, lists, Pages

/** "55 units", "1 unit", "3 entries": the Block's own word when its title is one plural word. */
export function countWords(block: Pick<Block, 'title'>, n: number) {
  const t = block.title.trim();
  const plural = /^[A-Za-z]+s$/.test(t) ? t.toLowerCase() : 'entries';
  const one = plural === 'entries' ? 'entry' : plural.replace(/(ss|sh|ch|x)es$/, '$1').replace(/([^s])s$/, '$1');
  return `${n} ${n === 1 ? one : plural}`;
}

/** A Block's summary when its intro doesn't make one: what it answers, in a player's words. */
const TYPE_SENTENCE: Partial<Record<BlockType, (game: string, title: string) => string>> = {
  characters: (g) => `Who's who in ${g}, and how to get them on your side.`,
  items: (g) => `What each one is for in ${g}, and where to get it.`,
  classes: (g) => `What your characters can become in ${g}.`,
  guide: (g) => `How to do it in ${g}, step by step.`,
  checklist: (g) => `What you can still miss in ${g}.`,
  timeline: (g) => `What happens when in ${g}.`,
  collection: (g, t) => `${t} in ${g}, and where to find them.`,
  planner: (g) => `Plan who you’ll take in ${g}, and what they’ll become.`,
  tierlist: (g, t) => `${t} in ${g}: everyone ranks, and the lists add up.`,
};

/** One sentence about a Block: its intro's first, unless that's an instruction ("Pick your Flame Lord…"). */
export function blockSentence(block: Pick<Block, 'intro' | 'type' | 'title' | 'planSetup'>, game: string) {
  const intro = (block.intro ?? '').trim().match(/^.*?[.!?](?=\s|$)/)?.[0] ?? (block.intro ?? '').trim();
  // A Planner of sheets has no party to plan.
  if (!intro && block.type === 'planner' && !block.planSetup?.roster) return `Plan what you’re doing in ${game}: pick from the app, and the columns fill themselves.`;
  return intro && !/^(pick|tap|choose|select|open)\b/i.test(intro) ? intro
    : TYPE_SENTENCE[block.type]?.(game, block.title) ?? `${block.title} in ${game}, built by its players.`;
}

/** Names in a line, the first n then "+N": "Eshmel, Cai, Troy +12". */
export const nameLine = (names: string[], n: number) => (names.length > n ? `${names.slice(0, n).join(', ')} +${names.length - n}` : names.join(', '));

/** Blocks whose entries usually have portraits or art, so a share can show one beside the heading. */
const PICTURED = new Set<BlockType>(['characters', 'classes', 'items']);

/**
 * A whole Block's key facts: one sentence, then what's in it, grouped the way the Block groups them
 * ("Clan leader (6)": names), numbered for guides and timelines. `shown` is what a visitor sees.
 */
export function blockFacts(block: Block, shown: Entry[], game: string): ShareFacts & { picture?: Entry } {
  const line = blockSentence(block, game);
  if (!shown.length) return { line, fields: [] };
  const picture = PICTURED.has(block.type) ? shown.find((e) => e.icon) : undefined;
  if (block.type === 'guide' || block.type === 'timeline') {
    const list = shown.slice(0, 10).map((e, i) => `${i + 1}. ${e.name}`);
    return { line, picture, fields: [{ label: countWords(block, shown.length), lines: shown.length > 10 ? [...list, `+${shown.length - 10} more`] : list }] };
  }
  // Grouped by the Block's first filter (Group, Weapon type...), biggest groups first.
  const by = block.filters?.[0];
  const groups = new Map<string, string[]>();
  if (by) for (const e of shown) for (const g of tagsOf(e, by)) groups.set(g, [...(groups.get(g) ?? []), e.name]);
  if (groups.size > 1) {
    const sorted = [...groups].sort((a, b) => b[1].length - a[1].length);
    const top = sorted.slice(0, 6).map(([g, names]) => `${g} (${names.length}): ${nameLine(names, 5)}`);
    const rest = sorted.length - 6;
    return { line, picture, fields: [{ label: countWords(block, shown.length), lines: rest > 0 ? [...top, `+${rest} more groups`] : top }] };
  }
  return { line, picture, fields: [{ label: countWords(block, shown.length), lines: [nameLine(shown.map((e) => e.name), 12)] }] };
}

/** A tier list as facts: one line per tier ("S · Eshmel, Cai…"), and how many lists make it. */
export function tierFacts(rows: { label: string; names: string[] }[], lists: number | null, label: string): ShareFacts {
  const used = rows.filter((r) => r.names.length);
  if (!used.length) return { line: lists === 0 ? 'No lists yet. Add yours.' : 'Nothing placed yet.', fields: [] };
  return {
    line: lists === null ? '' : lists === 1 ? '1 list so far' : `From ${lists} lists`,
    fields: [{ label, lines: used.slice(0, 7).map((r) => `${r.label} · ${nameLine(r.names, 7)}`) }],
  };
}

/** A party plan as facts: each unit and the classes planned for them ("Alexandra: Noble → Paladin"). */
export function partyFacts(members: { name: string; classes: string[] }[]): ShareFacts {
  if (!members.length) return { line: 'Nobody in this party yet.', fields: [] };
  return {
    line: `${members.length} ${members.length === 1 ? 'unit' : 'units'}, with their classes and gear`,
    fields: [{ label: 'The party', lines: members.slice(0, 12).map((m) => (m.classes.length ? `${m.name}: ${m.classes.join(' → ')}` : m.name)).concat(members.length > 12 ? [`+${members.length - 12} more`] : []) }],
  };
}

/** What a Block with no entries of its own is, in a few words. */
const EMPTY_WORDS: Partial<Record<BlockType, string>> = { tierlist: 'the community tier list', planner: 'plan yours' };

/** A whole Page as facts: its blurb, then each Block in a line ("Units · 55 units: Eshmel, Cai…"). */
export function pageFacts(blurb: string, blocks: { block: Block; shown: Entry[] }[]): ShareFacts {
  return {
    line: blurb,
    fields: [{
      label: 'On this Page',
      lines: blocks.slice(0, 8).map(({ block, shown }) => (shown.length ? `${block.title} · ${countWords(block, shown.length)}: ${nameLine(shown.map((e) => e.name), 4)}` : `${block.title} · ${EMPTY_WORDS[block.type] ?? 'nothing yet'}`)),
    }],
  };
}
