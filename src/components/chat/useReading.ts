'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { browserClient } from '@/lib/supabase/browser';
import { followChat, markChatRead, markMentionsRead, placeArgs, type ChatRef, type Follow } from '@/lib/chat-data';
import { refId, staleMentions, toMention, type Mention } from '@/lib/my-chats';
import { wasReturnedTo } from '@/lib/chat-trail';
import { showInList } from '@/app/g/[game]/workshop/chat/bits';
import { badgeNow, chatsChanged, followsChanged } from './badge';

// Reading and following an open chat (Build 29, docs/forums.md). What's been on screen is read, up to the newest message
// seen, which clears it from the bubble's number; a chat opened from "Your chats" starts at the last one read.

const READ_MS = 300;
/** How long to look for the last message read while a long chat's history arrives. */
const FIND_MS = 5000;

// Opening at the last message read -------------------------------------------------------------------------------------

let wanted: { chat: string; id: number } | null = null;
const OPEN_AT = 'village:open-at';
/** The next time this chat (chatId) shows, it opens at its last message up to `id`. Null: at its newest. */
export function openAt(chat: string, id: number | null) {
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

/** Your unread tags and replies, everywhere. */
export async function readMentions(all = false): Promise<Mention[]> {
  const db = browserClient();
  if (!db) return [];
  let q = db.from('chat_mentions').select('message_id, why, scope, game_id, thread_key, read_at, created_at');
  if (!all) q = q.is('read_at', null);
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

export interface Reading { follow: Follow | undefined; toggle: () => Promise<string | null> }

/**
 * An open chat: marks what's been on screen as read, and says whether you follow it (undefined until known).
 * `chat`: its list's name (data-chat-list). `ref`: which chat, or null while that isn't known. `last`: its newest
 * message; `mine`: how many of its messages are yours, since posting the first follows it.
 */
export function useReading({ chat, ref, me, last, mine, ready, olderKeys }: {
  chat: string; ref: ChatRef | null; me: string | null | undefined; last: number | undefined; mine: number; ready: boolean; olderKeys: string;
}): Reading {
  const [got, setGot] = useState<{ id: string; follow: Follow }>();
  const id = ref ? `${me}|${refId(ref)}` : '';
  const at = useRef(ref);
  useEffect(() => { at.current = ref; });

  useEffect(() => {
    const db = browserClient(), r = at.current;
    if (!db || !me || !r) return;
    let gone = false;
    const { p_scope, p_game } = placeArgs(r.place);
    let q = db.from('chat_thread_marks').select('follow').eq('scope', p_scope);
    q = p_game === null ? q.is('game_id', null) : q.eq('game_id', p_game);
    q = r.thread === null ? q.is('thread_key', null) : q.eq('thread_key', r.thread);
    q.limit(1).then(({ data, error }) => { if (!gone && !error) setGot({ id, follow: ((data?.[0]?.follow as Follow) ?? null) }); }, () => {});
    return () => { gone = true; };
  }, [id, me, mine]);

  const upto = useRef({ id: '', n: 0, saved: 0 });
  const save = useCallback(async () => {
    const r = at.current, u = upto.current;
    if (!r || u.id !== id || u.n <= u.saved) return;
    u.saved = u.n;
    // The older names only ever need it once: nothing new is stored under them.
    await readChat(r, u.n, olderKeys ? olderKeys.split('|') : []).catch(() => { u.saved = 0; });
  }, [id, olderKeys]);

  useEffect(() => {
    if (!ready || !last) return;
    if (upto.current.id !== id) upto.current = { id, n: 0, saved: 0 };
    let timer: ReturnType<typeof setTimeout> | undefined, find: ReturnType<typeof setInterval> | undefined;
    const look = () => {
      if (find || !me || document.visibilityState !== 'visible') return;
      const list = listOf(chat), seen = list ? seenIn(list) : 0;
      if (seen <= upto.current.n) return;
      upto.current.n = seen;
      clearTimeout(timer);
      timer = setTimeout(save, READ_MS);
    };
    const start = () => {
      clearInterval(find);
      find = undefined;
      const want = wanted?.chat === chat ? wanted.id : null;
      if (want === null || wasReturnedTo()) { look(); return; }
      const since = performance.now();
      const land = () => {
        const list = listOf(chat), all = list ? messagesIn(list) : [];
        const to = all.findLast((el) => idOf(el) <= want), late = performance.now() - since > FIND_MS;
        if (!to && !late) return;
        clearInterval(find);
        find = undefined;
        wanted = null;
        const el = to ?? all[0];
        if (el) showInList(el, true);
        setTimeout(look, 50);
      };
      find = setInterval(land, 120);
    };
    start();
    document.addEventListener('scroll', look, { capture: true, passive: true });
    document.addEventListener('visibilitychange', look);
    window.addEventListener('resize', look);
    window.addEventListener(OPEN_AT, start);
    return () => {
      clearInterval(find);
      // What was seen is saved even when the chat is left at once.
      if (timer) { clearTimeout(timer); save(); }
      document.removeEventListener('scroll', look, true);
      document.removeEventListener('visibilitychange', look);
      window.removeEventListener('resize', look);
      window.removeEventListener(OPEN_AT, start);
    };
  }, [chat, id, me, last, ready, save]);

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
  return { follow, toggle };
}
