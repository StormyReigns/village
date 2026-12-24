// Chat threads (docs/chat.md): every game has one chat, and each thing being built (an
// entry like Eshmel, a Block's setup) has a thread in it. A thread is named by a key for the
// thing itself, never its name, so renames don't break it:
//   card:<uuid>         an entry in the app
//   draft:<uuid>        a new entry's Draft, until it's published and gets a card
//   block:<block id>    a Block's setup
//   entry:<block>.<id>  an entry that isn't in the database yet
// Messages from before threads (a Draft's "Discuss") have no key, only the Draft they're
// about, and land in that Draft's thread.

export type ThreadKey = string;

interface DraftLike { id: string; cardId: string | null; action?: string; status?: string; blockKey?: string }
interface MessageLike {
  id: number; threadKey: string | null; draftId: string | null; createdAt: string;
  /** System notes (written by the database) aren't talk: see buildStream. */
  kind?: 'chat' | 'system'; event?: { type: string } | null;
}

export const entryThread = (blockId: string, entry: { id: string; ref?: { card: string } }): ThreadKey =>
  entry.ref ? `card:${entry.ref.card}` : `entry:${blockId}.${entry.id}`;

export const blockThread = (blockId: string): ThreadKey => `block:${blockId}`;

/**
 * The one chat an update belongs to (docs/forums.md, "One home per chat"): its entry's, or for a Block's setup, the
 * Block's (Build 27; each setup Draft had a chat of its own beside it). A suggested Page or Block has its own until it's
 * published, since its key is only a suggestion till then and may match a real Block's.
 */
export function draftThread(d: DraftLike): ThreadKey {
  if (d.cardId) return `card:${d.cardId}`;
  const ofBlock = d.action === 'setup' || ((d.action === 'add_block' || d.action === 'add_page') && d.status === 'stable');
  return ofBlock && d.blockKey ? blockThread(d.blockKey) : `draft:${d.id}`;
}

/** A line the Village posts in a game's forum (src/lib/forum-lines.ts): each has a key of its own, 'line:<id>'. */
export const isForumLine = (m: { kind?: 'chat' | 'system'; threadKey: string | null }) => m.kind === 'system' && Boolean(m.threadKey?.startsWith('line:'));

/** A new entry's thread moves to its card once the Draft is published, and a setup's is its Block's. */
export function resolveThread(key: ThreadKey, drafts: Map<string, DraftLike>): ThreadKey {
  if (!key.startsWith('draft:')) return key;
  const d = drafts.get(key.slice(6));
  return d ? draftThread(d) : key;
}

/** Which thread a message is in, or null for a message to the whole game. */
export function threadOf(m: MessageLike, drafts: Map<string, DraftLike>): ThreadKey | null {
  if (m.threadKey) return resolveThread(m.threadKey, drafts);
  if (m.draftId) return resolveThread(`draft:${m.draftId}`, drafts);
  return null;
}

/**
 * The game's chat as it reads: messages to everyone, and one card per thread, placed where
 * its newest message is, so a thread that's talking moves down to the latest spot. System
 * notes stay out of the cards: something published shows as its own one-line notice (the
 * detail is in the thread), and other notes (a decline) show only in the thread.
 */
export type StreamItem<M> =
  | { kind: 'message'; m: M }
  | { kind: 'system'; m: M }
  | { kind: 'thread'; key: ThreadKey; messages: M[]; at: string }
  /** A week's "was updated in the app" notices, rolled into one line (one per Market Day). */
  | { kind: 'week'; marketDay: string; notes: M[]; at: string };

/** When an item sits in the chat: its newest message. */
export const streamAt = <M extends MessageLike>(x: StreamItem<M>) => (x.kind === 'thread' || x.kind === 'week' ? x.at : x.m.createdAt);

/**
 * The Market Day a moment belongs to: the Sunday that ends its week (Monday to Sunday), as
 * "YYYY-MM-DD" in the reader's own time zone (Market Day is each Sunday: Countdown.tsx).
 */
export function marketDayOf(iso: string): string {
  const d = new Date(iso);
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function buildStream<M extends MessageLike>(messages: M[], drafts: Map<string, DraftLike>, weekOf?: (iso: string) => string): StreamItem<M>[] {
  const threads = new Map<ThreadKey, M[]>();
  const weeks = new Map<string, M[]>();
  const items: StreamItem<M>[] = [];
  for (const m of messages) {
    // The forum's own lines (src/lib/forum-lines.ts) are never the Workshop's.
    if (isForumLine(m)) continue;
    if (m.kind === 'system') {
      if (m.event?.type !== 'published' && m.event?.type !== 'batch_published') continue;
      // With weekOf, a week's notices become one line (the 2026-12-10 review: a hundred
      // "was updated" lines buried the talk). A week with only one keeps it as it is.
      if (!weekOf) { items.push({ kind: 'system', m }); continue; }
      const w = weekOf(m.createdAt);
      const list = weeks.get(w);
      if (list) list.push(m);
      else weeks.set(w, [m]);
      continue;
    }
    const key = threadOf(m, drafts);
    if (!key) { items.push({ kind: 'message', m }); continue; }
    const list = threads.get(key);
    if (list) list.push(m);
    else threads.set(key, [m]);
  }
  for (const [key, list] of threads) items.push({ kind: 'thread', key, messages: list, at: list.at(-1)!.createdAt });
  for (const [marketDay, notes] of weeks) items.push(notes.length === 1 ? { kind: 'system', m: notes[0] } : { kind: 'week', marketDay, notes, at: notes.at(-1)!.createdAt });
  const last = (x: StreamItem<M>) => (x.kind === 'thread' ? x.messages.at(-1)! : x.kind === 'week' ? x.notes.at(-1)! : x.m);
  return items.sort((a, b) => last(a).createdAt.localeCompare(last(b).createdAt) || last(a).id - last(b).id);
}
