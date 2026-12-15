// Fortune's Weave's items, filled in from words already in them (docs/blocks/items.md, the 2026-12-13 redesign):
// each "Where to get it" line gets its kind of source ("Shop: Dagsion Armorer"), each weapon and spell its symbols
// ("Effective against cavalry" → vs-cavalry), "Learned by ..." and "Only X can use it." move into "Who can use it"
// (linked to Units), and "10 uses" becomes the Uses number. Rules, not guesses: a line no rule knows stays as it
// was. Used by the starter data (fortunes-weave.ts) and by scripts/build-item-fill.ts, which writes the same
// changes into supabase/migrations/20261215000000_item_symbols.sql for the live entries.

import type { EntryContent, Section } from './types.ts';
import { ARSENAL, type Arm } from './fortunes-weave-arsenal.ts';

/** Fortune's Weave's kinds of source, with their glyphs (SOURCE_GLYPHS in src/lib/symbol-library.ts). */
export const FW_SOURCES = [
  { name: 'Shop', symbol: 'Store' }, { name: 'Crate', symbol: 'Package' }, { name: 'Trade', symbol: 'ArrowLeftRight' },
  { name: 'Found', symbol: 'MapPin' }, { name: 'Drop', symbol: 'Swords' }, { name: 'Quest', symbol: 'ScrollText' },
  { name: 'Starts with', symbol: 'UserRound' }, { name: 'Craft', symbol: 'Hammer' },
];

/** A "Where to get it" line with its kind in front, or the line as it was when no rule knows it. Leading words the
 *  kind already says ("Sold at", "Found in", "Dropped by") go. */
export function withKind(line: string): string {
  const l = line.trim();
  if (FW_SOURCES.some((k) => l.toLowerCase().startsWith(k.name.toLowerCase() + ':'))) return l;
  const rules: [RegExp, string, RegExp?][] = [
    [/^sold at /i, 'Shop', /^sold at /i],
    [/^(also )?sold by /i, 'Shop'],
    [/crates?\b/i, 'Crate', /^from /i],
    [/\btrade\b/i, 'Trade'],
    [/^found in /i, 'Found', /^found in /i],
    [/^in a chest/i, 'Found'],
    [/^dropped by /i, 'Drop', /^dropped by /i],
    [/^(complete|given|talk to|find|needs|finish|go to|pass|reward for|reach)\b/i, 'Quest'],
    [/own weapon|arrives on its own|^a free|^comes with/i, 'Starts with'],
  ];
  const hit = rules.find(([re]) => re.test(l));
  if (!hit) return l;
  const rest = hit[2] ? l.replace(hit[2], '') : l;
  return `${hit[1]}: ${rest.charAt(0).toUpperCase()}${rest.slice(1)}`;
}

/** The symbols (ids in Fortune's Weave's set, src/data/games.ts) that words in an item's text call for. */
export function symbolsIn(text: string): string[] {
  const rules: [RegExp, string][] = [
    [/\bfire magic\b/i, 'fire'], [/\blightning\b/i, 'thunder'], [/\bice magic\b/i, 'ice'], [/\bwind magic\b/i, 'wind'],
    [/\bdark magic\b/i, 'dark'], [/\blight magic\b|\bbeam of starlight\b/i, 'light'],
    [/against cavalry|felling cavalry/i, 'vs-cavalry'], [/against flying|flying units/i, 'vs-flying'], [/\barmou?red\b/i, 'vs-armored'],
    [/against beasts/i, 'vs-beasts'], [/\bundead\b/i, 'vs-undead'],
    [/\bcurse\b/i, 'curse'], [/\bpoison/i, 'poison'], [/restores (a little )?hp|heal power|heals you/i, 'heals'],
    [/stops? (a|the) (foe|target) from moving/i, 'stop'], [/from using magic/i, 'silence'], [/strikes twice|\bbrave\b/i, 'twice'],
  ];
  const out = rules.filter(([re]) => re.test(text)).map(([, id]) => id);
  // Long range: reaching 5 or more spaces ("Range 3–10").
  const reach = [...text.matchAll(/range \d+\s*[–-]\s*(\d+)/gi)].map((m) => Number(m[1]));
  if (reach.some((r) => r >= 5)) out.push('ranged');
  return [...new Set(out)];
}

/** Who can use it, read from "Learned by A, B (D), C." or "Only A and B can use it.": one line per unit, with the
 *  rank they learn it at as its note ("B: rank D"). Null when the text says neither. */
export function whoIn(text: string): string[] | null {
  const t = text.trim();
  const learned = /^learned by (.+?)\.?$/i.exec(t);
  const only = /^only (.+?) can use it\.?$/i.exec(t);
  const list = learned?.[1] ?? only?.[1];
  if (!list) return null;
  return list.split(/,\s*|\s+and\s+/).map((n) => n.trim()).filter(Boolean).map((n) => {
    const m = /^(.+?)\s*\(([^)]+)\)$/.exec(n);
    return m ? `${m[1]}: rank ${m[2]}` : n;
  });
}

/** "10 uses" in an item's text, as a number. */
export function usesIn(text: string): number | undefined {
  const m = /\b(\d+) uses?\b/i.exec(text);
  return m ? Number(m[1]) : undefined;
}

/** A name as two lists might each write it: "Miasma Δ" and "Miasma" are one spell (as `missing` in fortunes-weave.ts). */
const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim();
/** The researched weapon or spell with this name, for a starter entry that has less text than the research. */
export function researchFor(name: string): Arm | undefined {
  const n = norm(name);
  return ARSENAL.find((a) => { const m = norm(a.name); return m === n || m.replace(/ [a-z]$/, '') === n || norm(a.name.replace(/\s+\S$/, '')) === n; });
}

const WHERE = 'Where to get it';
const WHO = 'Who can use it';
export const SYMBOLS = 'Symbols';

/**
 * An item with its sources, symbols, who can use it and uses filled in from its own words (and, for a weapon or
 * spell, the research's), touching nothing a rule doesn't know. Running it twice changes nothing more.
 */
export function fillItem<E extends EntryContent>(e: E, opts: { research?: boolean } = {}): E {
  const arm = opts.research ? researchFor(e.name) : undefined;
  const who: string[] = [];
  const sections: Section[] = [];
  for (const s of e.sections) {
    if (s.label === WHERE) {
      const lines = s.text.split('\n').filter((l) => l.trim());
      const kept = lines.filter((l) => { const w = whoIn(l); if (w) who.push(...w); return !w; }).map(withKind);
      if (kept.length) sections.push({ ...s, text: kept.join('\n') });
      continue;
    }
    if (s.label === 'Note') {
      const w = whoIn(s.text);
      if (w) { who.push(...w); continue; }
    }
    sections.push(s);
  }
  const words = [...e.sections.map((s) => s.text), arm?.effect ?? '', arm?.note ?? ''].join('\n');
  if (!who.length && arm) for (const l of [arm.note ?? '', ...(arm.where ?? '').split('\n')]) { const w = whoIn(l); if (w) who.push(...w); }
  if (who.length && !sections.some((s) => s.label === WHO)) sections.push({ label: WHO, text: [...new Set(who)].join('\n') });
  const symbols = symbolsIn(words);
  if (symbols.length && !sections.some((s) => s.label === SYMBOLS)) sections.push({ label: SYMBOLS, text: symbols.join('\n') });
  const uses = usesIn(words);
  const stats = uses !== undefined && e.stats?.uses === undefined ? { ...(e.stats ?? {}), uses } : e.stats;
  return { ...e, sections, ...(stats ? { stats } : {}) };
}

/** Weapon types that strike only the next space unless their text says otherwise (Matt, 2026-12-14: the game's rule
 *  for close-combat weapons, which the sources don't state item by item). */
export const MELEE = ['Sword', 'Spear', 'Axe', 'Gauntlet'];
export const RANGE = 'Range';

/** "Range 1–2" in an item's text, as "1–2" (a single reach as "2"); a close-combat weapon that names none reaches
 *  "1". Undefined when neither says (magic, staffs, a type not listed). */
export function rangeIn(text: string, type?: string): string | undefined {
  const m = /\brange (\d+)(?:\s*[–-]\s*(\d+))?/i.exec(text);
  if (m) return m[2] && m[2] !== m[1] ? `${m[1]}–${m[2]}` : m[1];
  return type && MELEE.includes(type) ? '1' : undefined;
}

/**
 * A weapon or spell with a Range filled in (Matt, 2026-12-14: Compare couldn't show a wooden sword's reach next to a
 * Levin Sword's), from its own words or the research's; nothing when it has one or nothing says. Kept apart from
 * fillItem, whose output the live entries already have (20261215000000_item_symbols.sql); the live entries get this
 * from 20261217000000_item_range.sql (scripts/build-item-range.ts).
 */
export function withRange<E extends EntryContent>(e: E): E {
  if (e.sections.some((s) => s.label === RANGE)) return e;
  // A forged copy ("Levin Sword +3") reaches as far as the weapon it was forged from.
  const arm = researchFor(e.name) ?? researchFor(e.name.replace(/\s*\+\d+$/, ''));
  const words = [...e.sections.map((s) => s.text), arm?.effect ?? ''].join('\n');
  const range = rangeIn(words, e.categories?.['Weapon type']);
  return range ? { ...e, sections: [...e.sections, { label: RANGE, text: range }] } : e;
}
