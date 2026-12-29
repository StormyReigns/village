import type { EntryContent } from '@/data/pages';

// Publishing a fix merges it, part by part (supabase/migrations/20261219000000_merge_fixes.sql).
// This mirrors entry_parts, part_value and merge_entry there, so a fix's card can say what will
// happen before a moderator publishes it. Change both together.
//
// Parts: every top-level key, each stat on its own ('stats:<key>') and each section by its label
// ('sections:<label>'). A list or map (categories, routes, perRoute) is one part.

type Parts = Record<string, unknown>;

const trimmed = (s: string) => s.replace(/^\s+|\s+$/g, '');

/** An entry's parts, as one flat map. Blank sections are left out. */
export function entryParts(c: Partial<EntryContent> | undefined): Parts {
  const out: Parts = {};
  if (!c || typeof c !== 'object') return out;
  for (const [k, v] of Object.entries(c)) if (k !== 'stats' && k !== 'sections') out[k] = v;
  if (c.stats && typeof c.stats === 'object' && !Array.isArray(c.stats)) for (const [k, v] of Object.entries(c.stats)) out[`stats:${k}`] = v;
  if (Array.isArray(c.sections)) {
    for (const s of c.sections) {
      if (!s || typeof s !== 'object' || s.label == null) continue;
      const others = Object.keys(s).filter((k) => k !== 'label' && k !== 'text');
      if (trimmed(String(s.text ?? '')) === '' && others.length === 0) continue;
      out[`sections:${s.label}`] = s;
    }
  }
  return out;
}

/** A part's value for comparing: missing, null, blank, false, [] and {} are all empty; words are
 *  compared without spaces at either end. Returned as JSON text with sorted keys. */
function partValue(v: unknown): string | null {
  if (v === undefined || v === null || v === false || v === '') return null;
  if (Array.isArray(v) && v.length === 0) return null;
  if (typeof v === 'object' && !Array.isArray(v) && Object.keys(v as object).length === 0) return null;
  if (typeof v === 'string') return trimmed(v) === '' ? null : JSON.stringify(trimmed(v));
  if (typeof v === 'object' && !Array.isArray(v) && 'label' in (v as object) && 'text' in (v as object)) {
    const o = v as Record<string, unknown>;
    return sortedJson({ ...o, text: trimmed(String(o.text ?? '')) });
  }
  return sortedJson(v);
}

/** JSON with object keys sorted, as Postgres's jsonb compares objects regardless of key order. */
function sortedJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(sortedJson).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${sortedJson((v as Record<string, unknown>)[k])}`).join(',')}}`;
  return JSON.stringify(v);
}

export interface MergePlan {
  /** What will go live: the fix's changes on top of what's in the app now. */
  merged: EntryContent;
  /** Parts the fix changed that also changed in the app since, to something else. */
  clashes: string[];
}

/** Merges a fix written from `base` onto `cur`, what's in the app now. */
export function mergeEntry(base: EntryContent, mine: EntryContent, cur: EntryContent): MergePlan {
  const bp = entryParts(base), mp = entryParts(mine), cp = entryParts(cur);
  const out: Parts = { ...cp };
  const clashes: string[] = [];
  for (const p of [...new Set([...Object.keys(bp), ...Object.keys(mp)])].sort()) {
    if (partValue(bp[p]) === partValue(mp[p])) continue;
    if (partValue(bp[p]) !== partValue(cp[p]) && partValue(cp[p]) !== partValue(mp[p])) clashes.push(p);
    if (p in mp) out[p] = mp[p];
    else delete out[p];
  }
  const merged: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(out)) if (!k.startsWith('stats:') && !k.startsWith('sections:')) merged[k] = v;
  const statKeys = Object.keys(out).filter((k) => k.startsWith('stats:'));
  if ('stats' in cur || 'stats' in mine || statKeys.length) merged.stats = Object.fromEntries(statKeys.map((k) => [k.slice(6), out[k]]));
  const sections: unknown[] = [];
  const placed = new Set<string>();
  for (const s of [...(cur.sections ?? []), ...(mine.sections ?? [])]) {
    const p = `sections:${s.label}`;
    if (s.label == null || placed.has(p) || !(p in out)) continue;
    sections.push(out[p]);
    placed.add(p);
  }
  merged.sections = sections;
  if (!('categories' in merged)) merged.categories = {};
  return { merged: merged as unknown as EntryContent, clashes };
}

const WORDS: Record<string, string> = {
  name: 'Name', icon: 'Picture', iconFrame: 'Picture framing', description: 'Description', categories: 'Filters',
  routes: 'Appears on', perRoute: 'Route notes', stat: 'Key fact', order: 'Order', spot: 'Pin', wiki: 'Wiki page',
  spoiler: 'Spoiler', flag: 'Confirmed', source: 'Source', header: 'Tier card', videos: 'Videos',
};

/** Clashing parts in words, each once, in order: every stat is "Stats", a section is its field's
 *  label. `label` turns a section's label (a field key) into its name on the card. */
export function partWords(parts: string[], label: (key: string) => string = (k) => k): string[] {
  const out: string[] = [];
  for (const p of parts) {
    const w = p.startsWith('stats:') ? 'Stats' : p.startsWith('sections:') ? label(p.slice(9)) : p === 'description' ? label('description') : WORDS[p] ?? p;
    if (!out.includes(w)) out.push(w);
  }
  return out;
}

/** "Stats", "Name and Stats", "Name, Pin and Stats". */
export function joinWords(words: string[]): string {
  return words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}
