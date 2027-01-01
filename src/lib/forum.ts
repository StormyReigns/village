// The three forums (docs/forums.md, Build 26): a game's forum, the site forum and Village talk. One post model (a chat
// message with a topic, src/lib/chat-data.ts), three views. Rules, addresses and words live here; the screens are in
// src/components/forum/.

import type { Place } from './chat-data.ts';
import { threadOf, draftThread, type ThreadKey } from './threads.ts';

/**
 * When a Workshop chat shows under All in its game's forum:
 *   'immediate'           right away, a waiting update's chat included, before anyone has said a word;
 *   'after_first_reply'   once someone has replied (for a waiting update, its first message).
 * Change it here as the forum gets busier; the Workshop topic always shows them all. To see the other setting before
 * switching, add ?workshop_in_all=after_first_reply to a forum's address (it changes only what you see).
 */
export type WorkshopInAll = 'immediate' | 'after_first_reply';
export const WORKSHOP_IN_ALL: WorkshopInAll = 'immediate';
export const workshopInAll = (asked?: string | null): WorkshopInAll =>
  (asked === 'immediate' || asked === 'after_first_reply' ? asked : WORKSHOP_IN_ALL);

// Titles -------------------------------------------------------------------------------------------------------------
// A post is one message, so its title is its first line, with a blank line before the words.

export const TITLE_MAX = 120;
export const tidyTitle = (t: string) => t.replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX);
export const joinPost = (title: string, body: string) => [tidyTitle(title), body.trim()].filter(Boolean).join('\n\n');
export function splitPost(body: string): { title: string; rest: string } {
  const text = body.trim(), at = text.indexOf('\n');
  return at < 0 ? { title: text, rest: '' } : { title: text.slice(0, at).trim(), rest: text.slice(at + 1).trim() };
}

// Topics -------------------------------------------------------------------------------------------------------------

/** Each forum's topics as the database starts them (20261222000000_chat_data.sql), so the chips are there at once. The
 *  database's own list, with any a moderator added, replaces them a moment later. */
export const FIRST_TOPICS: Record<Place['scope'], { key: string; name: string }[]> = {
  game: [{ key: 'help', name: 'Help' }, { key: 'story', name: 'Story' }, { key: 'builds', name: 'Builds' }],
  site: [{ key: 'general', name: 'General' }, { key: 'ideas', name: 'Ideas' }],
  talk: [{ key: 'blocks', name: 'Blocks' }, { key: 'ideas', name: 'Ideas' }, { key: 'bugs', name: 'Bugs' }],
};

// Addresses ---

/** The Workshop's main chat, as a chat in the forum (it has no thread key of its own). */
export const MAIN_CHAT = 'main';
export const WORKSHOP_TOPIC = 'workshop';

/** The forum home (Build 62, docs/forums.md, "The forum home"): the front door to every chat. From a game it has an address in that
 *  game, so its bar and look stay and its own forum comes first. */
export const forumsHref = (game?: string | null) => (game ? `/g/${game}/forums` : '/forums');
export const forumPath = (p: Place) => (p.scope === 'game' ? `/g/${p.game}/forum` : p.scope === 'site' ? '/forum' : '/talk');
/** The chat-images folder a place's pictures go in. Outside a game it starts with "_", which no game's id can
 *  (20261223000000_forum_pictures.sql allows just these two). */
export const pictureFolder = (p: Place) => (p.scope === 'game' ? p.game : `_${p.scope}`);

const FILE = /^[0-9a-f-]{36}\.(webp|jpg|png|gif)$/;
/** Of the pictures a message lists, the ones its author put there: folder/author/file. The database asks the same of new
 *  messages (20261231300000_safety_gaps.sql); it's asked again before any file is deleted, so a message can never name
 *  someone else's. `folders`: where that message's pictures can be. */
export const ownPictures = (paths: string[], author: string | null | undefined, folders: string[]) => paths.filter((p) => {
  const [folder, who, file, ...more] = p.split('/');
  return Boolean(author) && folders.includes(folder) && who === author && FILE.test(file ?? '') && !more.length;
});

/** A forum (on a topic), a chat in it, or one message in that chat. `write`: with a new post started. */
export function forumHref(p: Place, at: { topic?: string | null; chat?: string | null; msg?: number | null; write?: boolean } = {}): string {
  const q = [
    at.topic && at.topic !== 'all' && `topic=${encodeURIComponent(at.topic)}`,
    at.chat && `chat=${at.chat.split(':').map(encodeURIComponent).join(':')}`,
    at.msg && `msg=${at.msg}`,
    at.write && 'new=1',
  ].filter(Boolean).join('&');
  return forumPath(p) + (q ? `?${q}` : '');
}

/** "Feedback on this Block": its post in Village talk, started. */
export const feedbackHref = (game: string, page: string, block: string) => `/talk?topic=blocks&about=${game}/${page}/${block}`;

/** One part of the path on top: its name and the level it opens. */
export interface Crumb {
  label: string; href: string;
  /** Goes there without leaving the page (the Workshop's own chat, from one of its threads). */
  go?: () => void;
}

/** What a forum is called: its game's name, or its own. */
export const forumName = (p: Place, gameName?: string | null) => (p.scope === 'game' ? gameName ?? p.game : p.scope === 'talk' ? 'Village talk' : 'Village forum');

/** Forums › Ocarina of Time › Help › Best Kokiri Sword route: the forum home first, then the forum (Build 62). In the header, the
 *  forum's name opens the list of forums (PageLine.tsx). */
export function crumbs(p: Place, gameName: string | null, topic?: { key: string; name: string } | null, chat?: { key: string; title: string } | null): Crumb[] {
  const out: Crumb[] = [{ label: 'Forums', href: forumsHref(p.scope === 'game' ? p.game : null) }, { label: forumName(p, gameName), href: forumPath(p) }];
  if (topic) out.push({ label: topic.name, href: forumHref(p, { topic: topic.key }) });
  if (chat) out.push({ label: chat.title, href: forumHref(p, { chat: chat.key }) });
  return out;
}

/** Where something was said, in a list from many forums: Ocarina of Time › Help. */
export const whereSaid = (p: Place, gameName: string | null, topic?: { key: string; name: string } | null): string[] => crumbs(p, gameName, topic).slice(1).map((c) => c.label);

// Rising -------------------------------------------------------------------------------------------------------------

export interface Activity { replies: number; reactions: number; lastAt: string }

/** How far back Rising looks. */
export const RISING_DAYS = 14;
/**
 * How strongly a post is rising: a point for being there, two for each reply and one for each reaction, fading as it
 * goes quiet (half as strong after about half a day without a word, a tenth after four days).
 */
export function risingScore(a: Activity, now = Date.now()): number {
  const quietHours = Math.max(0, (now - new Date(a.lastAt).getTime()) / 3600000);
  return (1 + 2 * a.replies + a.reactions) / (1 + quietHours / 12);
}
/** How many threads Rising shows. */
export const RISING_SHOWN = 5;
export const rising = <T extends Activity>(posts: T[], max = RISING_SHOWN, now = Date.now()): T[] =>
  posts.map((p) => ({ p, s: risingScore(p, now) })).sort((a, b) => b.s - a.s).slice(0, max).map((x) => x.p);

/** "Busy now" on the forum home: how many show, and how lately someone must have answered. With none that lately it looks as far back as
 *  Rising does; with none there either, starters show. */
export const BUSY = { show: 5, days: 3 } as const;
/** The most rising threads of every forum: the listed games', the site's and Village talk's. Only ones people are answering. */
export function busyNow<T extends Activity & { place: Place }>(posts: T[], listed: string[], max: number = BUSY.show, now = Date.now()): T[] {
  const within = (days: number) => rising(posts.filter(({ place: p, replies, lastAt }) => replies > 0 && now - new Date(lastAt).getTime() < days * 86400000
    && (p.scope !== 'game' || listed.includes(p.game))), max, now);
  const lately = within(BUSY.days);
  return lately.length ? lately : within(RISING_DAYS);
}

/** The forums in the order the home lists them: the game you came from, your games, Village talk, the site forum, then every other
 *  game, the one spoken in last first. `lastAt` is by placeCode (chat-search.ts), a game's being its id. */
export function forumOrder(from: string | null, yours: string[], listed: string[], lastAt: Record<string, string | null>): { near: Place[]; others: Place[] } {
  const game = (id: string): Place => ({ scope: 'game', game: id });
  const near = [...new Set([...(from ? [from] : []), ...yours.filter((g) => listed.includes(g))])];
  return {
    near: [...near.map(game), { scope: 'talk' }, { scope: 'site' }],
    others: listed.filter((g) => !near.includes(g)).sort((a, b) => (lastAt[b] ?? '').localeCompare(lastAt[a] ?? '')).map(game),
  };
}

/** When a game's forum counts as quiet, and what it borrows then (docs/forums.md, "Quiet forums"): fewer than `posts` posts
 *  with a word said in the last `days` days, and up to `show` busy threads from elsewhere. */
export const QUIET = { posts: 5, days: 3, show: 3 } as const;
export const isQuiet = (posts: { lastAt: string }[], now = Date.now()): boolean =>
  posts.filter((p) => now - new Date(p.lastAt).getTime() < QUIET.days * 86400000).length < QUIET.posts;
/** The busiest threads outside this game: the site forum's and other listed games', only ones people are answering. */
export function busyElsewhere<T extends Activity & { place: Place }>(posts: T[], here: string, listed: string[], now = Date.now()): T[] {
  return rising(posts.filter(({ place: p, replies, lastAt }) => replies > 0 && now - new Date(lastAt).getTime() < RISING_DAYS * 86400000
    && (p.scope === 'site' || (p.scope === 'game' && p.game !== here && listed.includes(p.game)))), QUIET.show, now);
}

/** How many starters nobody has answered show under All. Each is in its own topic too. */
export const STARTERS_SHOWN = 2;
/** A question Village asked to get a forum going, with no answer yet: a prompt, not talk. It's under everything people said, with no pin,
 *  until someone answers it; then it's a pinned post like any other. */
export const isPrompt = (p: { starter?: boolean; replies?: number }): boolean => Boolean(p.starter) && !p.replies;

/** Pinned posts on top, the newest pin first; then the rest in the order they came, starters nobody has answered last. */
export function pinnedFirst<T extends { pinned?: string; starter?: boolean; replies?: number }>(posts: T[]): T[] {
  const pinned = (p: T) => Boolean(p.pinned) && !isPrompt(p);
  return [...posts.filter(pinned).sort((a, b) => b.pinned!.localeCompare(a.pinned!)), ...posts.filter((p) => !pinned(p) && !isPrompt(p)), ...posts.filter(isPrompt)];
}

// Workshop chats in a game's forum -----------------------------------------------------------------------------------

interface Msg { id: number; threadKey: string | null; draftId: string | null; createdAt: string; kind?: 'chat' | 'system'; removed?: boolean }
interface Dr { id: string; cardId: string | null; status: string; createdAt: string }
export interface WorkshopChat<M, D> {
  /** Its thread, or null for the Workshop's main chat. */
  key: ThreadKey | null;
  /** People's words in it, oldest first (not the app's notices). */
  messages: M[];
  /** Its updates waiting for votes, oldest first. */
  waiting: D[];
  replies: number;
  at: string;
}

const isWaiting = (d: Dr) => d.status === 'open' || d.status === 'checking';

/** Every Workshop chat with something in it: talk, or an update waiting for votes. Newest first. */
export function workshopChats<M extends Msg, D extends Dr>(messages: M[], drafts: D[]): WorkshopChat<M, D>[] {
  const byId = new Map(drafts.map((d) => [d.id, d]));
  const chats = new Map<ThreadKey | null, WorkshopChat<M, D>>();
  const at = (key: ThreadKey | null) => {
    let c = chats.get(key);
    if (!c) { c = { key, messages: [], waiting: [], replies: 0, at: '' }; chats.set(key, c); }
    return c;
  };
  for (const m of messages) if (m.kind !== 'system' && !m.removed) at(threadOf(m, byId)).messages.push(m);
  for (const d of drafts) if (isWaiting(d)) at(draftThread(d)).waiting.push(d);
  // An update opens its own chat, so every message in it is a reply; elsewhere the first message opens it.
  const opened = new Set(drafts.map(draftThread));
  for (const c of chats.values()) {
    c.waiting.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    c.replies = c.key && opened.has(c.key) ? c.messages.length : Math.max(0, c.messages.length - 1);
    c.at = [c.messages.at(-1)?.createdAt ?? '', c.waiting.at(-1)?.createdAt ?? ''].sort().at(-1)!;
  }
  return [...chats.values()].sort((a, b) => b.at.localeCompare(a.at));
}

export const showsInAll = (c: { replies: number }, rule: WorkshopInAll) => rule === 'immediate' || c.replies > 0;

// Empty topics -------------------------------------------------------------------------------------------------------

const EMPTY: Record<string, string> = {
  'game:all': 'Nobody has started a chat here yet. Be the first through the door.',
  'game:help': 'Nobody is stuck. Suspicious. Ask the first question.',
  'game:story': 'No theories yet. Someone has to go first.',
  'game:builds': 'No builds here yet. Show off yours.',
  'game:workshop': 'The Workshop is quiet. Say hi to the builders.',
  'site:all': 'The square is quiet. Say hello.',
  'talk:all': 'No feedback yet. What would you change about Village?',
  'talk:blocks': 'Nobody has picked a Block apart yet. Go on.',
  'talk:bugs': 'No bugs reported. Seen one anyway?',
};
/** One friendly line for a topic with nothing in it yet. */
export const emptyLine = (scope: Place['scope'], topic: string) => EMPTY[`${scope}:${topic}`] ?? 'Nothing here yet. Yours could be the first.';
