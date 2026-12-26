'use client';

import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { browserClient } from '@/lib/supabase/browser';
import { followChat, markChatRead, markMentionsRead, placeArgs, type ChatRef, type Follow } from '@/lib/chat-data';
import { refId, staleMentions, toMention, type Mention } from '@/lib/my-chats';
import { wasReturnedTo } from '@/lib/chat-trail';
import { firstAfter, newLine, newSince, NEW_PART, opening, type ChatKind } from '@/lib/new-part';
import { deviceMark, saveDeviceMark } from '@/lib/read-marks';
import { badgeNow, chatsChanged, followsChanged } from './badge';
import { watchNew, type NewRows } from './new-rows';

// Reading and following an open chat (Build 29; the new part, Build 38: docs/forums.md, "Reading"). It opens at its first
// new message, those are tinted until they've been on screen, and what's been on screen is read, up to the newest message
// seen, which clears it from the bubble's number.

const READ_MS = 300;
/** How often a chat that isn't on screen yet (a phone's other tab) is looked for again. */
const FIND_MS = 150;

// Opening at the last message read -------------------------------------------------------------------------------------

let wanted: { chat: string; id: number | 'newest' } | null = null;
const OPEN_AT = 'village:open-at';
/** The next time this chat (chatId) shows, it opens after `id`, the last message read, or at it if none was; or at its
 *  newest, whatever is new in it. Null: where it would by itself. */
export function openAt(chat: string, id: number | 'newest' | null) {
  wanted = id === null ? null : { chat, id };
  // It may be open already, under the list.
  window.dispatchEvent(new Event(OPEN_AT));
}

const listOf = (chat: string) => [...document.querySelectorAll<HTMLElement>('[data-chat-list]')].find((el) => el.dataset.chatList === chat && el.offsetParent !== null);
const idOf = (el: Element) => Number(el.id.slice(4));
const messagesIn = (list: HTMLElement) => [...list.querySelectorAll<HTMLElement>(':scope > [id^="msg-"]')];

/** The newest message whose start is on screen, or 0. */
function seenIn(list: HTMLElement): number {
  const box = list.getBoundingClientRect();
  let seen = 0;
  for (const el of messagesIn(list)) {
    const r = el.getBoundingClientRect();
    if (r.height && r.top < box.bottom - 8) seen = Math.max(seen, idOf(el));
  }
  return seen;
}

/** Your unread tags and replies, everywhere. `all`: the read ones too. `why`: only those. */
export async function readMentions(all = false, why?: Mention['why']): Promise<Mention[]> {
  const db = browserClient();
  if (!db) return [];
  let q = db.from('chat_mentions').select('message_id, why, scope, game_id, thread_key, read_at, created_at');
  if (!all) q = q.is('read_at', null);
  // A call for the mods you're one of is a tag too.
  if (why) q = why === 'tag' ? q.in('why', ['tag', 'mods']) : q.eq('why', why);
  const { data, error } = await q.order('message_id', { ascending: false }).limit(200);
  if (error) throw new Error(error.message);
  return ((data ?? []) as Record<string, unknown>[]).map(toMention).filter((m): m is Mention => m !== null);
}

/** You've read this chat up to `upto`. `olderKeys`: names its older messages are still stored under. */
export async function readChat(ref: ChatRef, upto: number, olderKeys: string[] = []) {
  const db = browserClient();
  if (!db || !upto) return;
  const done = await Promise.all([ref.thread, ...olderKeys].map((thread) => markChatRead(db, { ...ref, thread }, upto)));
  if (!done.every((r) => r.ok)) return;
  // One the mark had already passed (staleMentions) needs clearing by hand. Only looked for when something is new.
  if (badgeNow()) {
    const stuck = staleMentions(await readMentions(), ref, upto);
    if (stuck) await markMentionsRead(db, stuck);
  }
  chatsChanged();
}

/** Moves a list and tells it so at once: the browser says nothing when it's there already (a list still empty), and it
 *  would go on following the newest message (useStickToBottom). */
function put(list: HTMLElement, y: number) {
  list.scrollTop = y;
  list.dispatchEvent(new Event('scroll'));
}

/** Puts the chat where it opens. False while its list or that message isn't on screen yet. `mark`: the last message read,
 *  0 for none, undefined while that isn't known. */
function place(chat: string, mark: number | undefined, fresh: number[], kind: ChatKind): boolean {
  const list = listOf(chat);
  if (!list) return false;
  const want = wanted?.chat === chat ? wanted.id : null;
  // Going back to a chat returns to the message it was left at (useChatStop), and an address may name one (useShowMessage).
  if (wasReturnedTo() || list.dataset.shown !== undefined) return true;
  if (want === null && new URLSearchParams(window.location.search).has('msg')) return true;
  const to = want === null ? opening(mark, fresh, kind) : want === 'newest' ? want : mark === 0 ? want : firstAfter(fresh, want) ?? 'newest';
  if (typeof to !== 'number') { put(list, to === 'start' ? 0 : list.scrollHeight); return true; }
  const rows = messagesIn(list), i = rows.findIndex((el) => idOf(el) >= to);
  if (i < 0) return false;
  const top = (el: Element) => el.getBoundingClientRect().top;
  const line = rows[i].previousElementSibling, first = line?.matches('[data-new-line]') ? line : rows[i];
  put(list, list.scrollTop + Math.max(top(rows[Math.max(0, i - NEW_PART.context)]), top(first) - list.clientHeight * NEW_PART.reach) - top(list));
  return true;
}

export interface Reading {
  follow: Follow | undefined; toggle: () => Promise<string | null>;
  /** The message with "New" above it. */
  newAt: number | null;
}
/** One visit to a chat. */
interface Visit {
  chat: string;
  /** Everything after this was new as it opened. Undefined until that's known. */
  since?: number;
  /** It's where it opens, and no longer moved by us. */
  landed: boolean;
  /** Messages whose tint has gone. */
  seen: Set<number>;
  rows?: NewRows;
}
const visitTo = (chat: string): Visit => ({ chat, landed: false, seen: new Set() });

/**
 * An open chat: opens it in its place, tints what's new, marks what's been on screen as read, and says whether you follow
 * it (undefined until known). `chat`: its list's name (data-chat-list). `ref`: which chat, or null while that isn't known.
 * `all`: its messages, `fresh`: those by other people, `last`: its newest; `mine`: how many are yours, since posting the
 * first follows it. `whole`: its older messages are in too. `on`: false while the list is narrowed to a part of it.
 */
export function useReading({ chat, ref, kind, me, all, fresh, last, mine, ready, whole = true, on = true, olderKeys }: {
  chat: string; ref: ChatRef | null; kind: ChatKind; me: string | null | undefined; all: number[]; fresh: number[]; last: number | undefined;
  mine: number; ready: boolean; whole?: boolean; on?: boolean; olderKeys: string;
}): Reading {
  const [got, setGot] = useState<{ id: string; follow: Follow }>();
  const id = ref ? `${me}|${refId(ref)}` : '', key = `${id}|${olderKeys}`;
  // How far it was read as it opened. What's read or posted since doesn't move it. Null: couldn't be read.
  const [mark, setMark] = useState<{ key: string; upto: number | null }>();
  const at = useRef(ref);
  useLayoutEffect(() => { at.current = ref; });

  useEffect(() => {
    const db = browserClient(), r = at.current;
    if (me === undefined || !r) return;
    const known = deviceMark(me, refId(r)), first = (upto: number | null) => setMark((m) => (m?.key === key ? m : { key, upto }));
    if (!db || !me) { first(known ?? 0); return; }
    let gone = false;
    const { p_scope, p_game } = placeArgs(r.place);
    let q = db.from('chat_thread_marks').select('thread_key, follow, last_read_id').eq('scope', p_scope);
    q = p_game === null ? q.is('game_id', null) : q.eq('game_id', p_game);
    q = r.thread === null ? q.is('thread_key', null) : olderKeys ? q.in('thread_key', [r.thread, ...olderKeys.split('|')]) : q.eq('thread_key', r.thread);
    q.then(({ data, error }) => {
      if (gone) return;
      if (error) { first(known ?? null); return; }
      const rows = data ?? [];
      setGot({ id, follow: ((rows.find((x) => x.thread_key === r.thread)?.follow as Follow) ?? null) });
      // This device may have read further a moment ago, with the database still to hear of it.
      first(Math.max(known ?? 0, ...rows.map((x) => Number(x.last_read_id) || 0)));
    }, () => { if (!gone) first(known ?? null); });
    return () => { gone = true; };
  }, [id, key, me, mine, olderKeys]);

  // Where it opens, and the new part -----------------------------------------------------------------------------------
  const visit = useRef<Visit>(visitTo(chat));
  const [line, setLine] = useState<{ chat: string; at: number }>();
  const newAt = line?.chat === chat ? line.at : null;
  const upto = mark?.key === key ? mark.upto : undefined;

  /** Runs with every change to the chat until it's in place, then only tints what comes in. */
  const arrange = useEffectEvent(() => {
    if (visit.current.chat !== chat) {
      visit.current.rows?.stop();
      visit.current = visitTo(chat);
      delete listOf(chat)?.dataset.shown;
    }
    const v = visit.current, r = at.current;
    if (!last || !on) return;
    const known = ready && whole && upto !== undefined;
    if (known && v.since === undefined) {
      v.since = newSince(upto, last);
      const first = newLine(v.since, all, fresh);
      // Drawn first, then this runs again.
      if (first !== newAt) { setLine(first === null ? undefined : { chat, at: first }); return; }
    }
    if (!v.landed) {
      // Until the database has answered, the best guess: this device's own mark.
      const there = place(chat, known ? (upto === null ? last : upto) : r ? deviceMark(me, refId(r)) : undefined, fresh, kind);
      if (there && known) { v.landed = true; if (wanted?.chat === chat) wanted = null; }
    }
    const list = listOf(chat);
    if (v.since === undefined || !list) return;
    if (v.rows?.list !== list) { v.rows?.stop(); v.rows = watchNew(list, (row) => v.seen.add(idOf(row))); }
    const others = new Set(fresh);
    let came: HTMLElement | undefined;
    for (const row of messagesIn(list)) {
      const n = idOf(row);
      if (n <= v.since || !others.has(n) || v.seen.has(n) || row.dataset.new !== undefined) continue;
      v.rows.add(row);
      came ??= row;
    }
    // Something came in while you were further up, or away: "New" goes above it, unless there's new before it.
    if (came && newAt === null && upto) {
      const row = came;
      setTimeout(() => {
        if (visit.current !== v || list.querySelector(':scope > [data-new=""]') !== row) return;
        if (document.visibilityState !== 'visible' || row.getBoundingClientRect().top >= list.getBoundingClientRect().bottom - 8) setLine({ chat, at: idOf(row) });
      }, 100);
    }
  });
  useLayoutEffect(() => { arrange(); }, [chat, me, upto, all, fresh, last, ready, whole, on, newAt]);
  useEffect(() => {
    // It may be loaded and not on screen.
    const t = setInterval(() => { if (visit.current.landed) clearInterval(t); else arrange(); }, FIND_MS);
    const again = () => { if (wanted?.chat !== chat) return; delete listOf(chat)?.dataset.shown; visit.current.landed = false; arrange(); };
    // They've started reading or typing: it stays where it is.
    const theirs = (e: Event) => {
      if (e.type === 'keydown' || (e.target instanceof Element && e.target.closest('[data-chat-list]') === listOf(chat))) {
        const list = listOf(chat);
        if (list && !visit.current.landed) list.dataset.shown = '';
      }
    };
    const events = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
    events.forEach((ev) => window.addEventListener(ev, theirs, { capture: true, passive: true }));
    window.addEventListener(OPEN_AT, again);
    return () => {
      clearInterval(t);
      events.forEach((ev) => window.removeEventListener(ev, theirs, true));
      window.removeEventListener(OPEN_AT, again);
    };
  }, [chat]);
  useEffect(() => () => { visit.current.rows?.stop(); visit.current = visitTo(''); }, []);

  // What's been read ---------------------------------------------------------------------------------------------------
  const read = useRef({ id: '', n: 0, saved: 0 });
  const save = useCallback(async () => {
    const r = at.current, u = read.current;
    if (!r || me === undefined || u.id !== id || u.n <= u.saved) return;
    u.saved = u.n;
    saveDeviceMark(me, refId(r), u.n);
    // The older names only ever need it once: nothing new is stored under them.
    if (me) await readChat(r, u.n, olderKeys ? olderKeys.split('|') : []).catch(() => { u.saved = 0; });
  }, [id, me, olderKeys]);

  useEffect(() => {
    if (!ready || !on || !last) return;
    if (read.current.id !== id) read.current = { id, n: 0, saved: 0 };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = () => {
      if (!visit.current.landed || me === undefined || document.visibilityState !== 'visible') return;
      const list = listOf(chat), seen = list ? seenIn(list) : 0;
      if (seen <= read.current.n) return;
      read.current.n = seen;
      clearTimeout(timer);
      timer = setTimeout(save, READ_MS);
    };
    look();
    // Going to its place may not scroll it at all.
    const soon = setInterval(() => { if (visit.current.landed) { clearInterval(soon); look(); } }, FIND_MS);
    document.addEventListener('scroll', look, { capture: true, passive: true });
    document.addEventListener('visibilitychange', look);
    window.addEventListener('resize', look);
    return () => {
      clearInterval(soon);
      // What was seen is saved even when the chat is left at once.
      if (timer) { clearTimeout(timer); save(); }
      document.removeEventListener('scroll', look, true);
      document.removeEventListener('visibilitychange', look);
      window.removeEventListener('resize', look);
    };
  }, [chat, id, me, last, ready, on, save]);

  const follow = got?.id === id ? got.follow : undefined;
  const toggle = async () => {
    const db = browserClient(), r = at.current;
    if (!db || !r || follow === undefined) return null;
    const on = follow !== 'self' && follow !== 'auto';
    setGot({ id, follow: on ? 'self' : 'off' });
    await save();
    const done = await followChat(db, r, on);
    if (!done.ok) { setGot({ id, follow }); return done.error; }
    followsChanged();
    return null;
  };
  return { follow, toggle, newAt };
}
