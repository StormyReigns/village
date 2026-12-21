import type { Block, EntryContent } from '../data/pages/types.ts';
import { changesBetween, type Change } from './changes.ts';
import { fieldsOf } from './fields.ts';
import type { GameSymbol } from './symbol-library.ts';

// "Just built" says what changed (Build 20, docs/home.md): one short line per published Draft, from the same change
// keys as ghosts (src/lib/changes.ts). "HP growth 45 to 50", "3 stat growths", "New picture", "Picture and Recruit".
// Never a spoiler field's words, and never long writing: a write-up only says it was added or updated.

export interface ChangeLine {
  text: string;
  /** The new picture, when the change is a picture. */
  image?: string;
  /** Symbols it added, to show small beside the line. */
  symbols?: GameSymbol[];
}

/** Housekeeping a player wouldn't call a change to the entry. */
const QUIET = new Set(['order', 'wiki', 'spoiler', 'flag']);
const SHORT = 30;

const singular = (s: string) => s.replace(/s$/i, '');
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** "Picture, HP and 2 more". */
function listOf(parts: string[]): string {
  if (parts.length <= 2) return parts.join(' and ');
  return `${parts[0]}, ${parts[1]} and ${parts.length - 2} more`;
}

/**
 * What one published Draft changed, as a line, or null when there's nothing to say beyond "updated" (a new entry,
 * or only housekeeping changed): the caller falls back to its usual words.
 */
export function changeLine(base: EntryContent | undefined, result: EntryContent, block: Block, symbols: GameSymbol[] = []): ChangeLine | null {
  if (!base) return null;
  const changes = changesBetween(base, result, block, [], symbols).filter((c) => !QUIET.has(c.key));
  if (!changes.length) return null;
  const fields = fieldsOf(block);
  const chartName = (key: string) => (key === 'stats' ? '' : fields.find((f) => `chart:${f.key}` === key)?.label ?? '');
  const secret = (c: Change) => {
    const key = c.key.replace(/^(cat|section):/, '');
    return Boolean(fields.find((f) => f.key === key)?.spoiler);
  };

  // Group by part: every stat of one chart is one part ("Growths"), anything else is its own.
  const parts = new Map<string, Change[]>();
  for (const c of changes) parts.set(c.key, [...(parts.get(c.key) ?? []), c]);

  if (parts.size === 1) {
    const [key, cs] = [...parts][0];
    const c = cs[0];
    if (key === 'stats' || key.startsWith('chart:')) {
      const chart = chartName(key);
      if (cs.length > 1) return { text: chart ? `${cs.length} stat ${lower(chart)}` : `${cs.length} stats` };
      const name = chart ? `${c.label} ${lower(singular(chart))}` : c.label;
      if (c.before === undefined) return { text: `${name} ${c.after} added` };
      if (c.after === undefined) return { text: `${name} removed` };
      return { text: `${name} ${c.before} to ${c.after}` };
    }
    if (key === 'icon') return { text: c.label === 'Picture framing' ? 'Picture reframed' : c.before ? 'New picture' : 'Picture added', ...(result.icon ? { image: result.icon } : {}) };
    if (key === 'name') return { text: c.before ? `Renamed from ${c.before}` : 'Named' };
    if (key === 'spot') return { text: c.before ? 'Pin moved' : 'Pin placed' };
    const symbolField = fields.find((f) => f.symbols && `section:${f.key}` === key);
    if (symbolField) {
      const had = new Set((base.sections.find((s) => s.label === symbolField.key)?.text ?? '').split('\n').map((x) => x.trim()));
      const added = (result.sections.find((s) => s.label === symbolField.key)?.text ?? '').split('\n').map((x) => x.trim())
        .filter((id) => id && !had.has(id)).map((id) => symbols.find((s) => s.id === id)).filter((s): s is GameSymbol => Boolean(s));
      if (added.length) return { text: `${added.map((s) => s.name).join(', ')} added`, symbols: added };
      return { text: `${c.label} updated` };
    }
    // A key fact or a tag: its words, when they're short and not a spoiler. Anything longer only says what happened.
    const words = (key === 'stat' || key.startsWith('cat:')) && !secret(c)
      && (c.before ?? '').length <= SHORT && (c.after ?? '').length <= SHORT;
    if (c.before === undefined) return { text: words ? `${c.label}: ${c.after}` : `${c.label} added` };
    if (c.after === undefined) return { text: `${c.label} removed` };
    return { text: words ? `${c.label} ${c.before} to ${c.after}` : `${c.label} updated` };
  }

  // Several parts from one publish: one line naming them.
  const names = [...parts].map(([key, cs]) => {
    if (key === 'stats' || key.startsWith('chart:')) return chartName(key) || 'Stats';
    if (key === 'icon') return 'Picture';
    if (key === 'spot') return 'Pin';
    return cs[0].label;
  });
  const image = parts.has('icon') && result.icon ? { image: result.icon } : {};
  return { text: listOf([...new Set(names)]), ...image };
}
