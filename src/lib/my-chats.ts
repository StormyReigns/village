// "Your chats" (Build 29, docs/forums.md): the list behind the header's bubble. The database gives the chats you follow
// or posted in (my_chats) and the messages that tag you or answer yours (chat_mentions); this puts the two together.

import { placeOf, type ChatRef, type MyChat } from './chat-data.ts';

export interface Mention { messageId: number; why: 'tag' | 'reply'; ref: ChatRef; read: boolean; at: string }

export interface ListedChat {
  ref: ChatRef;
  following: boolean;
  /** Everything new in it since you last read it. */
  unread: number;
  /** The part of that aimed at you: all of it in a chat you follow, else only tags and replies. The bubble's number is
   *  these added up. */
  aimed: number;
  /** Someone tagged you in it. */
  tagged: boolean;
  lastId: number | null;
  lastAt: string;
  /** Opens at the last message up to this one (openAt). Null: at the newest, there's nothing new. */
  openAt: number | null;
}

export type ChatFilter = 'all' | 'unread' | 'tagged';

export const refId = (r: ChatRef) => `${r.place.scope}|${r.place.scope === 'game' ? r.place.game : ''}|${r.thread ?? ''}`;

export function toMention(r: Record<string, unknown>): Mention | null {
  const place = placeOf(r.scope as string, (r.game_id as string) ?? null);
  return place && {
    messageId: Number(r.message_id), why: r.why === 'reply' ? 'reply' : 'tag', read: r.read_at != null, at: r.created_at as string,
    ref: { place, thread: (r.thread_key as string) ?? null },
  };
}

/** Your chats, newest talk first. One you're only tagged in is here too: its number is on the bubble. */
export function listChats(chats: MyChat[], mentions: Mention[]): ListedChat[] {
  const by = new Map<string, Mention[]>();
  for (const m of mentions) by.set(refId(m.ref), [...(by.get(refId(m.ref)) ?? []), m]);
  const out: ListedChat[] = chats.map((c) => {
    const mine = by.get(refId(c.ref)) ?? [], fresh = mine.filter((m) => !m.read);
    by.delete(refId(c.ref));
    const unread = Math.max(c.unread, fresh.length);
    return {
      ref: c.ref, following: c.following, unread, aimed: c.following ? unread : fresh.length, tagged: mine.some((m) => m.why === 'tag'),
      lastId: c.lastId, lastAt: c.lastAt ?? '', openAt: unread ? c.lastReadId || oldest(fresh) : null,
    };
  });
  for (const mine of by.values()) {
    const fresh = mine.filter((m) => !m.read), last = mine.reduce((a, b) => (b.messageId > a.messageId ? b : a));
    // Unfollowed or never joined: only what's aimed at you brings it here.
    if (!fresh.length && !mine.some((m) => m.why === 'tag')) continue;
    out.push({
      ref: last.ref, following: false, unread: fresh.length, aimed: fresh.length, tagged: mine.some((m) => m.why === 'tag'),
      lastId: last.messageId, lastAt: last.at, openAt: oldest(fresh),
    });
  }
  return out.sort(newestFirst);
}
const oldest = (m: Mention[]) => (m.length ? Math.min(...m.map((x) => x.messageId)) : null);
const newestFirst = (a: ListedChat, b: ListedChat) => b.lastAt.localeCompare(a.lastAt);

/** A Block's setup used to have chats of its own, one per update, now all in the Block's (docs/forums.md): rows whose
 *  chat turns out to be the same one become one row. `home`: the chat each is in now. */
export function joinSame(list: ListedChat[], home: (r: ChatRef) => ChatRef): ListedChat[] {
  const out = new Map<string, ListedChat>();
  for (const c of list) {
    const ref = home(c.ref), id = refId(ref), had = out.get(id);
    if (!had) { out.set(id, { ...c, ref }); continue; }
    const last = (c.lastId ?? 0) > (had.lastId ?? 0) ? c : had;
    out.set(id, {
      ref, following: had.following || c.following, unread: had.unread + c.unread, aimed: had.aimed + c.aimed, tagged: had.tagged || c.tagged,
      lastId: last.lastId, lastAt: last.lastAt,
      openAt: had.openAt === null ? c.openAt : c.openAt === null ? had.openAt : Math.min(had.openAt, c.openAt),
    });
  }
  return [...out.values()].sort(newestFirst);
}

export const filterChats = <T extends Pick<ListedChat, 'unread' | 'tagged'>>(list: T[], f: ChatFilter): T[] =>
  list.filter((c) => (f === 'unread' ? c.unread > 0 : f === 'tagged' ? c.tagged : true));

/**
 * Unread tags and replies the read mark has already passed. Posting moves your mark (20261222000000_chat_data.sql), and
 * mark_chat_read only clears mentions when the mark moves, so one that arrived just before your own message would stay
 * new for good. Returns the message to clear up to, or null when there's none, or when that would also clear an older
 * one waiting in another chat (it clears once that one is read).
 */
export function staleMentions(mentions: Mention[], here: ChatRef, readUpTo: number): number | null {
  const fresh = mentions.filter((m) => !m.read), id = refId(here);
  const stuck = fresh.filter((m) => refId(m.ref) === id && m.messageId <= readUpTo);
  if (!stuck.length) return null;
  const upto = Math.max(...stuck.map((m) => m.messageId));
  return fresh.some((m) => m.messageId <= upto && refId(m.ref) !== id) ? null : upto;
}

/** Who "@" offers: people in this chat first, then others, nobody twice and never you. */
export function peopleFor<T extends { id: string }>(here: T[], others: T[], me: string | null | undefined, max = 8): T[] {
  const seen = new Set<string>(me ? [me] : []);
  return [...here, ...others].filter((p) => !seen.has(p.id) && seen.add(p.id)).slice(0, max);
}

