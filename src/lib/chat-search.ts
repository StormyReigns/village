// The one search across chats, entries and Blocks (Build 41, docs/forums.md, "Search"): what's asked, what comes back, and
// the line each result shows with the match marked. The sheet is src/components/chat/SearchSheet.tsx; the database's side,
// search_chats (20261231500000_search.sql), decides what may be found at all, and search_chats_close which come closest when no
// message has every word (20261231800000_closest_matches.sql).

import { placeOf, type Place } from './chat-data.ts';
import { forumHref, MAIN_CHAT, splitPost, whereSaid } from './forum.ts';
import { searchWords, words } from './search.ts';
import type { GameThing } from './thing-search.ts';

/** `show`: rows of each kind before "Show all"; `min`: letters before anything is asked. */
export const SEARCH = { show: 5, min: 2, things: 20 } as const;

/** A place as the search names it: a game's id, or the two outside a game. */
export const placeCode = (p: Place) => (p.scope === 'game' ? p.game : `_${p.scope}`);
export const placeFromCode = (code: string): Place => (code === '_site' ? { scope: 'site' } : code === '_talk' ? { scope: 'talk' } : { scope: 'game', game: code });

export interface Filters { /** Just this place (placeCode), or ''. */ only: string; answered: boolean; things: boolean; /** Just this person's, or ''. */ from: string }
export const NO_FILTERS: Filters = { only: '', answered: false, things: false, from: '' };
/** These ask about messages, so entries and Blocks step aside. */
export const onlyMessages = (f: Filters) => f.answered || f.things || Boolean(f.from);

/** A search left for one of its results, kept in its step of the browser's history: Back opens it the same (SearchHost.tsx). */
export interface KeptSearch {
  here: string; typed: string; on: Filters;
  /** Who "From someone" lists. */
  people: { id: string; name: string }[];
  /** The groups showing all of theirs. */
  whole: string[];
  /** How far down the results were, and the one picked. */
  top: number; href: string;
  /** How far down the page under it was. */
  y?: number;
}

/** What to look for in what's typed: "how do I get goliath" looks for "goliath". Empty until there's enough. */
export function wanted(typed: string): string {
  const q = searchWords(typed).slice(0, 8).join(' ');
  return q.length >= SEARCH.min ? q : '';
}
export const searchArgs = (q: string, here: string, f: Filters, open: string[]) =>
  ({ p_words: q, p_here: here || null, p_only: f.only || null, p_open: open, p_answered: f.answered, p_things: f.things, p_from: f.from || null });

/** An entry or a Block, with its address in the app and the Page (and Block) it's on. */
export interface FoundThing extends GameThing { href: string; on: string[] }

export interface FoundRow {
  id: number | string; scope: string; game_id: string | null; thread_key: string | null; about: string | null; topic_key: string | null; topic_name: string | null;
  body: string; spoiler: boolean; best: boolean; answered: boolean; created_at: string;
  author_id: string; username: string | null; display_name: string | null;
}
export interface FoundMessage {
  id: number; place: Place; href: string;
  /** Its post's title, when it's the post itself. */
  title: string | null;
  /** Its words (a post's, after the title), codes and all. None for a spoiler. */
  body: string;
  spoiler: boolean; best: boolean; answered: boolean; at: string;
  author: { id: string; name: string };
  /** Where it was said: Ocarina of Time › Help › Which boots first? */
  path: (gameName: (id: string) => string) => string[];
}

/** One found message as the sheet shows it; null for one that isn't anywhere a chat opens. */
export function toFound(r: FoundRow): FoundMessage | null {
  const place = placeOf(r.scope, r.game_id), id = Number(r.id);
  if (!place || (!r.thread_key && place.scope !== 'game')) return null;
  const post = r.thread_key === `post:${id}`, said = splitPost(r.body);
  const topic = r.topic_key ? { key: r.topic_key, name: r.topic_name ?? r.topic_key } : null;
  return {
    id, place, title: post ? said.title : null, body: r.spoiler ? '' : post ? said.rest : r.body.trim(),
    spoiler: r.spoiler, best: r.best, answered: r.answered, at: r.created_at,
    author: { id: r.author_id, name: r.display_name || r.username || 'A villager' },
    href: forumHref(place, { chat: r.thread_key ?? MAIN_CHAT, msg: id }),
    path: (gameName) => {
      const all = whereSaid(place, place.scope === 'game' ? gameName(place.game) : null, topic);
      return post ? all : [...all, r.thread_key ? r.about ?? 'A chat' : 'Workshop chat'];
    },
  };
}

/** The most messages search_chats answers with: with this many there may be others. */
export const FOUND_MOST = 30;

/** A chat with matching messages, as Page search lists it: one row however many of its messages match. */
export interface Conversation {
  /** Its thread, or 'main' for the Workshop's own chat. */
  key: string; title: string; topic: string | null;
  /** Its title has every word, so that's what to show; else `hit` is the message to show, and where a tap lands. */
  inTitle: boolean; hit: FoundMessage;
}
/** The found messages by the chat they're in: the ones named by the words first, else in the order they came. */
export function conversationsIn(rows: FoundRow[], query: string): Conversation[] {
  const q = searchWords(query), all = new Map<string, Conversation>();
  const named = (title: string) => { const said = title.match(WORD) ?? []; return q.length > 0 && q.every((x) => said.some((w) => answers(w, [x]))); };
  for (const r of rows) {
    const hit = toFound(r), key = r.thread_key ?? MAIN_CHAT;
    if (!hit) continue;
    const had = all.get(key);
    if (!had) { const title = hit.title ?? (r.thread_key ? r.about ?? 'A chat' : 'Workshop chat'); all.set(key, { key, title, topic: r.topic_name, inTitle: named(title), hit }); }
    // Found by its title: the post itself, which says who asked.
    else if (had.inTitle && hit.title) had.hit = hit;
  }
  const list = [...all.values()];
  return [...list.filter((c) => c.inTitle), ...list.filter((c) => !c.inTitle)];
}

/** Everyone in these messages once, for "From someone". */
export const peopleIn = (found: FoundMessage[]) => [...new Map(found.map((m) => [m.author.id, m.author])).values()].sort((a, b) => a.name.localeCompare(b.name));

export interface Piece { text: string; hit: boolean }
const WORD = /[\p{L}\p{N}][\p{L}\p{N}\p{M}'’]*/gu;
const plain = (w: string) => (w.length > 4 ? w.replace(/(ies|es|s|ing|ed)$/, '') : w);
/** Does a word in a message answer one that was typed? As the database matches: half a word, or another form of it. */
function answers(word: string, q: string[]) {
  const w = words(word).join('');
  return q.some((x) => w.startsWith(x) || (x.length >= 4 && w.length >= 3 && plain(w) === plain(x)));
}

/** The words with what was searched for marked. */
export function markHits(text: string, query: string): Piece[] {
  const q = searchWords(query), out: Piece[] = [];
  let at = 0;
  if (q.length) for (const m of text.matchAll(WORD)) {
    if (!answers(m[0], q)) continue;
    if (m.index > at) out.push({ text: text.slice(at, m.index), hit: false });
    out.push({ text: m[0], hit: true });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ text: text.slice(at), hit: false });
  return out;
}

/** The part of a message around its first match, on one line: "…behind the third waterfall, you'll…". */
export function around(text: string, query: string, before = 36, max = 160): Piece[] {
  const line = text.replace(/\s+/g, ' ').trim(), first = markHits(line, query).findIndex((p) => p.hit);
  const hit = first < 0 ? 0 : markHits(line, query).slice(0, first).reduce((n, p) => n + p.text.length, 0);
  let from = hit > before ? line.indexOf(' ', hit - before) + 1 : 0;
  if (from > hit) from = hit;
  const part = line.slice(from, from + max);
  return markHits((from ? '…' : '') + part + (from + max < line.length ? '…' : ''), query);
}

/** A new post asking what was searched for: Help in a game, else the forum's first topic. */
export function askHref(place: Place, typed: string): string {
  const title = typed.replace(/\s+/g, ' ').trim();
  return forumHref(place, { topic: place.scope === 'game' ? 'help' : place.scope === 'site' ? 'general' : 'blocks', write: true }) + (title ? `&title=${encodeURIComponent(title)}` : '');
}
