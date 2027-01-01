import type { Block, Entry, EntryContent, Section } from '@/data/pages/types';
import { mergeEntry, joinWords } from './merge.ts';
import { changesBetween, fieldPart, type Change, type RouteName } from './changes.ts';
import { byFields, fieldsOf } from './fields.ts';
import type { GameSymbol } from './symbol-library.ts';

// Waiting updates shown as ghosts on an entry's card (Build 14, docs/blocks/ghosts.md): which parts a waiting Draft
// changes, what to draw, and the words around it. The browser loads the Drafts (src/components/app/waiting.ts); the
// card draws them (src/components/app/Ghost.tsx).

/** An open Draft on an entry in the app, as the page loads it. */
export interface WaitingDraft {
  id: string;
  cardId: string;
  blockKey: string;
  /** The revision it was written on; null for Drafts from before that was kept. */
  baseRevision: number | null;
  action: 'edit' | 'remove';
  kind: string;
  theory: boolean;
  createdAt: string;
  content: EntryContent;
  /** Why, for a removal. */
  source?: string | null;
  /** Its writer's username, else their name. */
  author: string;
  authorId: string;
}

/** One waiting update, ready to draw over the live entry. */
export interface Ghost {
  draft: WaitingDraft;
  /** Asks for the entry to be taken out of the app: the whole card is marked. */
  removal: boolean;
  changes: Change[];
  /** What the card draws in ghost view: the live entry with the Draft's parts laid over it, and the parts it takes
   *  away kept, so they can show struck through. */
  shown: EntryContent;
  /** What would go live: the Draft merged onto the live entry (for Pending, laid into your own view). */
  merged: EntryContent;
  /** "Stat growths", "Description and Recruit": the parts it changes. */
  title: string;
}

/** A fix written on an older version: it has to be merged onto what's live now before comparing, or newer
 *  published edits would look as if the fix undoes them (the Workshop does the same, useMergePlan). */
export function needsBase(d: { action: string; baseRevision: number | null }, live: Pick<Entry, 'ref'>): boolean {
  return d.action === 'edit' && d.baseRevision != null && live.ref?.revision != null && d.baseRevision !== live.ref.revision;
}

type GhostBlock = Pick<Block, 'statName' | 'stats'> & Partial<Pick<Block, 'fields' | 'type'>>;

/**
 * A waiting Draft as a ghost over `live`. `base` is the version the Draft was written on, when that isn't the live
 * one (needsBase). Null when it changes nothing any more (what it says is already in the app).
 */
export function ghostOf(live: EntryContent, d: WaitingDraft, base: EntryContent | undefined, block: GhostBlock, routes: RouteName[], symbols: GameSymbol[] = []): Ghost | null {
  if (d.action === 'remove') return { draft: d, removal: true, changes: [], shown: live, merged: live, title: 'Take this out of the app' };
  const merged = base ? mergeEntry(base, d.content, live).merged : d.content;
  const changes = changesBetween(live, merged, block, routes, symbols);
  if (!changes.length) return null;
  return { draft: d, removal: false, changes, shown: unionOf(live, merged), merged, title: updateTitle(changes, block) };
}

const blank = (s?: string | null) => !s || !s.trim();

/** The Draft's version with whatever it takes away put back, so a removed part can be drawn struck through. */
export function unionOf(live: EntryContent, next: EntryContent): EntryContent {
  const out = JSON.parse(JSON.stringify(next)) as EntryContent;
  out.categories ??= {};
  out.sections ??= [];
  if (!out.icon && live.icon) { out.icon = live.icon; out.iconFrame = live.iconFrame; }
  if (blank(out.description) && !blank(live.description)) out.description = live.description;
  if (blank(out.stat) && !blank(live.stat)) out.stat = live.stat;
  for (const [k, v] of Object.entries(live.categories ?? {})) if (blank(out.categories[k]) && !blank(v)) out.categories[k] = v;
  for (const [k, v] of Object.entries(live.stats ?? {})) if (typeof out.stats?.[k] !== 'number') out.stats = { ...out.stats, [k]: v };
  const addBack = (into: Section[], from: Section[]) => {
    for (const s of from) if (!blank(s.text) && !into.some((x) => x.label === s.label && !blank(x.text))) {
      const at = into.findIndex((x) => x.label === s.label);
      if (at >= 0) into[at] = s; else into.push(s);
    }
  };
  addBack(out.sections, live.sections ?? []);
  for (const [r, ss] of Object.entries(live.perRoute ?? {}) as [string, Section[]][]) {
    out.perRoute ??= {};
    const mine = [...(out.perRoute[r as keyof typeof out.perRoute] ?? [])];
    addBack(mine, ss ?? []);
    out.perRoute[r as keyof typeof out.perRoute] = mine;
  }
  return out;
}

/** What one part's changes add up to: all new, all taken away, or changed. */
export function markOf(changes: Change[]): 'new' | 'removed' | 'changed' {
  if (changes.every((c) => c.before === undefined)) return 'new';
  if (changes.every((c) => c.after === undefined)) return 'removed';
  return 'changed';
}

/** The changes by part, in order. */
export function byPart(changes: Change[]): Map<string, Change[]> {
  const out = new Map<string, Change[]>();
  for (const c of changes) out.set(c.key, [...(out.get(c.key) ?? []), c]);
  return out;
}

/** The parts' names, for "Stat growths · by kestrel_fw · 2 days ago": a chart by its name, a route's version by its
 *  section. Two named, then "and 3 more". */
export function updateTitle(changes: Change[], block: GhostBlock): string {
  const fields = byFields({ type: block.type ?? 'collection' }) ? fieldsOf(block) : block.fields ?? [];
  const named = (key: string) => fields.find((f) => fieldPart(f) === key)?.label;
  const words: string[] = [];
  for (const c of changes) {
    const w = c.key === 'stats' || c.key.startsWith('chart:') ? named(c.key) ?? 'Stats'
      : c.route ? named(c.key) ?? c.key.slice('section:'.length)
      : c.label;
    if (!words.includes(w)) words.push(w);
  }
  return words.length <= 2 ? joinWords(words) : `${words[0]}, ${words[1]} and ${words.length - 2} more`;
}

/** "1 update waiting", "3 updates waiting". */
export const waitingWords = (n: number) => `${n} update${n === 1 ? '' : 's'} waiting`;

/** "just now", "5 minutes ago", "yesterday", "2 days ago", "3 weeks ago", else a date. Only in the browser. */
export function agoWords(iso: string, now = Date.now()): string {
  const mins = Math.round((now - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'} ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return 'yesterday';
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.round(days / 7)} weeks ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export interface DiffPiece { op: 'same' | 'add' | 'del'; text: string }

/** Words of `before` and `after`, kept, struck or added (a line break is its own word, "\n"). Long texts that would
 *  take too long to line up word by word show as all struck, then all added. */
export function wordDiff(before = '', after = ''): DiffPiece[] {
  const words = (t: string) => t.replace(/\n/g, ' \n ').split(/[ \t]+/).filter(Boolean);
  const a = words(before), b = words(after);
  const out: DiffPiece[] = [];
  const push = (op: DiffPiece['op'], w: string) => {
    const last = out[out.length - 1];
    if (last?.op === op) last.text += ` ${w}`; else out.push({ op, text: w });
  };
  if (a.length * b.length > 250_000) {
    a.forEach((w) => push('del', w));
    b.forEach((w) => push('add', w));
    return out;
  }
  // The longest run of words both share, then walk it.
  const lcs = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) {
    lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  }
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { push('same', a[i]); i++; j++; }
    else if (lcs[i + 1][j] >= lcs[i][j + 1]) push('del', a[i++]);
    else push('add', b[j++]);
  }
  while (i < a.length) push('del', a[i++]);
  while (j < b.length) push('add', b[j++]);
  return out;
}

/** A diff cut to what changed and a few words around it, for a chat: long unchanged stretches and very long new ones end in "…". */
export function cutDiff(pieces: DiffPiece[], around = 8, most = 80): DiffPiece[] {
  return pieces.map((p, i) => {
    const w = p.text.split(' ');
    if (p.op !== 'same') return w.length > most ? { ...p, text: `${w.slice(0, most).join(' ')} …` } : p;
    const first = i === 0, last = i === pieces.length - 1;
    if (w.length <= (first || last ? around : around * 2) + 2) return p;
    const head = first ? [] : w.slice(0, around), tail = last ? [] : w.slice(-around);
    return { ...p, text: [...head, '…', ...tail].join(' ') };
  });
}

/**
 * Updates a player keeps in their own view ("Show in my app"), laid over the live entry the same way publishing
 * would, oldest first. Two that change the same part: the newer one's shows, and the part is named in `twice`.
 */
export function pendingOf(live: EntryContent, shown: Ghost[]): { content: EntryContent; twice: string[]; newest: Map<string, Ghost> } {
  let content = live;
  const count = new Map<string, number>();
  const newest = new Map<string, Ghost>();
  for (const g of [...shown].filter((x) => !x.removal).sort((a, b) => a.draft.createdAt.localeCompare(b.draft.createdAt))) {
    content = mergeEntry(live, g.merged, content).merged;
    for (const k of new Set(g.changes.map((c) => c.key))) { count.set(k, (count.get(k) ?? 0) + 1); newest.set(k, g); }
  }
  return { content, twice: [...count].filter(([, n]) => n > 1).map(([k]) => k), newest };
}
