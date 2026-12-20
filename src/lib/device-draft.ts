// Work kept on this device until it's sent (CLAUDE.md, safety rule 10): one helper for every kind,
// keyed by what the work is about (game, Block, entry), never one slot per game.
//
// Each piece is stored as `{ v, at }` under `village:draft:<game>:<kind>:<block>:<entry>`. Unsent work
// expires after a week, and a game keeps its newest 10 (the oldest go first). Two kinds aren't unsent
// work and are kept for good, outside the 10: a tier list made signed out (it's the player's list) and
// which column of a pasted sheet went to which field (a remembered choice).
//
// Before Build 10 each place had its own key (see OLD below); the first read for a game moves them.

export type DraftKind =
  | 'entry'         // a fix or a new entry (unsent.ts)
  | 'setup'         // a Block's fields (FieldSetup)
  | 'add-block'     // a new Block (AddBlock)
  | 'add-page'      // a new Page with its first Block (AddBlock)
  | 'pins'          // pins placed in the map editor (MapSetup)
  | 'places'        // places added in the map editor (MapSetup)
  | 'paste'         // a pasted sheet (PasteSheet)
  | 'paste-columns' // which column is which field (PasteSheet), kept for good
  | 'question'      // a question typed before signing in (Questions)
  | 'tiers';        // your tier list on this device (useTierList), kept for good

export interface DraftAbout { game: string; kind: DraftKind; block?: string; entry?: string }
export interface DeviceDraft<T> { about: DraftAbout; value: T; savedAt: number }

export const WEEK = 7 * 24 * 60 * 60 * 1000;
/** Unsent pieces kept per game. */
export const KEEP = 10;
const LASTING: ReadonlySet<DraftKind> = new Set(['paste-columns', 'tiers']);

const enc = (s: string | undefined) => encodeURIComponent(s ?? '-');
const prefix = (game: string) => `village:draft:${enc(game)}:`;
export const draftKey = (a: DraftAbout) => `${prefix(a.game)}${a.kind}:${enc(a.block)}:${enc(a.entry)}`;

function parseKey(key: string): DraftAbout | null {
  if (!key.startsWith('village:draft:')) return null;
  const [game, kind, block, entry] = key.slice('village:draft:'.length).split(':');
  if (!game || !kind || block === undefined || entry === undefined) return null;
  const dec = (s: string) => (s === '-' ? undefined : decodeURIComponent(s));
  return { game: decodeURIComponent(game), kind: kind as DraftKind, block: dec(block), entry: dec(entry) };
}

function store(): Storage | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}

type Kept = { v: unknown; at: number };
function readRaw(s: Storage, key: string): Kept | null {
  try {
    const r = JSON.parse(s.getItem(key) ?? 'null') as Kept | null;
    return r && typeof r === 'object' && 'v' in r && typeof r.at === 'number' ? r : null;
  } catch { return null; }
}
const expired = (kind: DraftKind, at: number, now: number) => !LASTING.has(kind) && now - at >= WEEK;

/** Drops a game's expired pieces, and its unsent ones past the newest KEEP. */
function prune(s: Storage, game: string, now = Date.now()) {
  const mine: { key: string; at: number }[] = [];
  for (const key of keysOf(s, prefix(game))) {
    const a = parseKey(key);
    if (!a || LASTING.has(a.kind)) continue;
    const r = readRaw(s, key);
    if (!r || expired(a.kind, r.at, now)) { s.removeItem(key); continue; }
    mine.push({ key, at: r.at });
  }
  mine.sort((x, y) => y.at - x.at).slice(KEEP).forEach((m) => s.removeItem(m.key));
}

function keysOf(s: Storage, start: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < s.length; i++) { const k = s.key(i); if (k?.startsWith(start)) out.push(k); }
  return out;
}

/** Where each kind was kept before Build 10, by game. `rest` is what follows the prefix (a Block id). */
const OLD: { kind: DraftKind; prefix: (g: string) => string; exact?: boolean }[] = [
  { kind: 'entry', prefix: (g) => `village:${g}:unsent-draft`, exact: true },
  { kind: 'question', prefix: (g) => `village:${g}:unsent-question`, exact: true },
  { kind: 'add-block', prefix: (g) => `village:add-block:${g}`, exact: true },
  { kind: 'add-page', prefix: (g) => `village:add-page:${g}`, exact: true },
  { kind: 'setup', prefix: (g) => `village:setup:${g}:` },
  { kind: 'pins', prefix: (g) => `village:pins:${g}:` },
  { kind: 'places', prefix: (g) => `village:newplaces:${g}:` },
  { kind: 'paste', prefix: (g) => `village:paste-draft:${g}:` },
  { kind: 'paste-columns', prefix: (g) => `village:paste-columns:${g}:` },
  { kind: 'tiers', prefix: (g) => `village:${g}:tiers:` },
];
const adopted = new Set<string>();

/** Moves a game's work from the old keys, once a page load. */
function adopt(s: Storage, game: string) {
  if (adopted.has(game)) return;
  adopted.add(game);
  const now = Date.now();
  for (const o of OLD) {
    const p = o.prefix(game);
    for (const old of o.exact ? (s.getItem(p) === null ? [] : [p]) : keysOf(s, p)) {
      try {
        const v = JSON.parse(s.getItem(old) ?? 'null') as unknown;
        let about: DraftAbout = { game, kind: o.kind, block: o.exact ? undefined : old.slice(p.length) };
        let at = now;
        if (o.kind === 'entry' && v && typeof v === 'object') {
          // The old single slot: it named its own Block and entry, and when it was saved.
          const u = v as { blockId?: string; entryId?: string; savedAt?: number };
          about = { game, kind: 'entry', block: u.blockId, entry: u.entryId ?? 'new' };
          at = typeof u.savedAt === 'number' ? u.savedAt : now;
        }
        const key = draftKey(about);
        if (v != null && !expired(o.kind, at, now) && s.getItem(key) === null) s.setItem(key, JSON.stringify({ v, at }));
      } catch { /* unreadable: nothing to move */ }
      s.removeItem(old);
    }
  }
  prune(s, game, now);
}

/** Forgets which games were already moved (tests only). */
export function resetAdopted() { adopted.clear(); }

/** One piece of work kept on this device: read it, save it (null or undefined clears it), or clear it. */
export function deviceDraft<T>(about: DraftAbout) {
  const key = draftKey(about);
  return {
    key,
    read(): T | null {
      const s = store();
      if (!s) return null;
      try {
        adopt(s, about.game);
        const r = readRaw(s, key);
        if (!r) return null;
        if (expired(about.kind, r.at, Date.now())) { s.removeItem(key); return null; }
        return r.v as T;
      } catch { return null; }
    },
    /** When it was last saved, or null. */
    savedAt(): number | null {
      const s = store();
      return s ? readRaw(s, key)?.at ?? null : null;
    },
    save(v: T | null | undefined) {
      const s = store();
      if (!s) return;
      try {
        adopt(s, about.game);
        if (v == null) { s.removeItem(key); return; }
        s.setItem(key, JSON.stringify({ v, at: Date.now() }));
        if (!LASTING.has(about.kind)) prune(s, about.game);
      } catch { /* storage full or blocked: nothing to keep it in */ }
    },
    clear() {
      try { store()?.removeItem(key); } catch { /* storage blocked */ }
    },
  };
}

/** A game's pieces of one kind, newest first. */
export function deviceDrafts<T>(game: string, kind: DraftKind): DeviceDraft<T>[] {
  const s = store();
  if (!s) return [];
  try {
    adopt(s, game);
    const now = Date.now();
    const out: DeviceDraft<T>[] = [];
    for (const key of keysOf(s, `${prefix(game)}${kind}:`)) {
      const about = parseKey(key);
      const r = readRaw(s, key);
      if (!about || !r || expired(kind, r.at, now)) continue;
      out.push({ about, value: r.v as T, savedAt: r.at });
    }
    return out.sort((a, b) => b.savedAt - a.savedAt);
  } catch { return []; }
}
