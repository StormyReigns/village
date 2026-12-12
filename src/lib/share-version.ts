import type { Block, Entry } from '../data/pages/types.ts';

// Share links carry a short content version (?v=abc1234) that changes whenever what the card
// shows changes, so a link shared after an edit gets a fresh preview instead of Discord's cached
// copy (it keeps one for about 30 minutes). The same version goes on the card picture's address.
// Plain functions, used by the server (the card, the page's preview text) and the share buttons.

/** A version looks like this: 7 letters and digits. Anything else (?v=2) is ignored. */
export const VERSION_RE = /^[0-9a-z]{7}$/;

/** A short, steady fingerprint of some strings (FNV-1a), as 7 letters and digits. */
export function hashVersion(parts: string[]): string {
  let h = 0x811c9dc5;
  for (const ch of parts.join('\u0001')) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36).padStart(7, '0').slice(-7);
}

/** What a signed-out visitor sees by default: real entries (not a band's header card), no spoilers. */
export const shownEntries = (block: Pick<Block, 'entries'>) => block.entries.filter((e) => !e.header && !e.spoiler);

/** A Block's version: its title and intro, and each entry a visitor sees, at its published revision. */
export const blockVersion = (block: Pick<Block, 'title' | 'intro' | 'entries'>) =>
  hashVersion([block.title, block.intro ?? '', ...shownEntries(block).map((e) => `${e.id}:${e.ref?.revision ?? 0}`)]);

/** An entry's version: its published revision. */
export const entryVersion = (entry: Pick<Entry, 'id' | 'ref'>) => hashVersion([`${entry.id}:${entry.ref?.revision ?? 0}`]);

/** A Tier list Block's version: the raw community tallies (lists per piece per tier, by card) and how many lists. */
export function tierVersion(counts: Map<string, Record<string, number>>, total: number): string {
  const parts = [...counts].flatMap(([card, c]) => Object.entries(c).filter(([, n]) => n > 0).map(([t, n]) => `${card}:${t}:${n}`));
  return hashVersion([String(total), ...parts.sort()]);
}

/** A share path with its version on the end. */
export const withVersion = (path: string, v?: string | null) => (v ? `${path}${path.includes('?') ? '&' : '?'}v=${v}` : path);

/** True when a link's ?v= is one of ours and isn't the current version: the content changed since it was shared. */
export const isStale = (linkV: string | null | undefined, current: string | null | undefined) =>
  Boolean(linkV && current && VERSION_RE.test(linkV) && linkV !== current);

// ---------------------------------------------------------------------------- dates and text

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Dec 12" (or "Dec 12, 2026" with the year), in UTC so the server and the picture agree. */
export function shortDate(iso: string, year = false): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}${year ? `, ${d.getUTCFullYear()}` : ''}`;
}

/** The newest of some dates (ISO strings), or null. */
export function newest(dates: (string | null | undefined)[]): string | null {
  let best: string | null = null;
  let bestT = -Infinity;
  for (const d of dates) {
    const t = d ? Date.parse(d) : NaN;
    if (!Number.isNaN(t) && t > bestT) { best = d!; bestT = t; }
  }
  return best;
}

const bytes = (s: string) => new TextEncoder().encode(s).length;

/** Cut text to fit in n bytes (Discord counts bytes), at a word, with "…". */
export function clipBytes(s: string, n: number): string {
  if (bytes(s) <= n) return s;
  let out = s;
  while (out && bytes(out + '…') > n) out = out.slice(0, out.lastIndexOf(' ') > 0 ? out.lastIndexOf(' ') : out.length - 1);
  return out.replace(/[\s,.;:·]+$/, '') + '…';
}

/** The first sentence of a Block's intro, for a one-line summary. */
export const firstSentence = (s: string | undefined) => (s ?? '').trim().match(/^.*?[.!?](?=\s|$)/)?.[0] ?? (s ?? '').trim();

/** "1 list", "3 lists". */
export const lists = (n: number) => `${n} ${n === 1 ? 'list' : 'lists'}`;

/**
 * A tier list in a line: "S: Eshmel, Cai · A: Leda, Fabio +2 · 1 list so far", as many tiers and
 * names as fit in the room given (bytes), so the end (how many lists) always shows.
 */
export function tierLine(rows: { label: string; names: string[] }[], total: number, room: number): string {
  const tail = total === 1 ? '1 list so far' : `from ${lists(total)}`;
  const used = rows.filter((r) => r.names.length);
  if (!used.length) return 'No lists yet. Add yours.';
  const parts: string[] = [];
  const fits = (p: string[]) => bytes([...p, tail].join(' · ')) <= room;
  for (const r of used) {
    // Each tier gets as many names as still fit, then "+N"; a tier with no room left is dropped.
    let k = r.names.length;
    let part = `${r.label}: ${r.names.join(', ')}`;
    while (k > 1 && !fits([...parts, part])) { k--; part = `${r.label}: ${r.names.slice(0, k).join(', ')} +${r.names.length - k}`; }
    if (!fits([...parts, part])) break;
    parts.push(part);
  }
  return [...parts, tail].join(' · ');
}

/** A Block's or entry's share card picture, from its share path: /g/a/b/c?v=x → /og/a/b/c?v=x. Null for other links. */
export function cardImagePath(path: string): string | null {
  const m = path.match(/^\/g\/([^/?#]+)\/([^/?#]+)\/([^/?#]+)(\?[^#]*)?$/);
  if (!m) return null;
  const v = new URLSearchParams(m[4] ?? '').get('v');
  return withVersion(`/og/${m[1]}/${m[2]}/${m[3]}`, v);
}
