'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { browserClient } from '@/lib/supabase/browser';
import { myChatCounts } from '@/lib/chat-data';
import { REPORTS } from '@/lib/inbox';
import { useViewAsSetting } from '@/components/viewAs';

// The number on the header's bubble (Build 29, docs/forums.md): tags, replies to you, and new posts in chats you follow,
// as the database counts them (my_chat_counts), never general talk. One copy for the whole page however many headers it
// has. Live: your own mentions, notices and the chats you follow each have a line; every minute it's counted again, which
// covers whatever a line can't (a game's main chat, more than 100 follows). What the line does carry is read again only on
// coming back to the tab and every few minutes, in case the line was down (2026-12-27, docs/database-use.md).

const POLL_MS = 60_000;
/** One in this many of those reads everything, not only the count. */
const ALL_EVERY = 5;
/** Longer than reading a chat takes to be saved (useReading), so a message in the chat you're in never flashes a number. */
const SOON_MS = 1200;
/** As many chats as one live line can watch. */
const WATCHED = 100;

export interface Badge { count: number; /** Reports and concerns nobody has handled and you haven't opened: moderators only (docs/staff.md). */ reports: number; /** The game of the newest of them. */ reportGame: string | null; /** Goes up when something may have changed since the page opened (the number moved, a live line spoke, something was read
 *  here, the tab was come back to), so an open list reads itself again. Not for the first count: a list reads itself as it opens (Build 77). */ version: number }
const NONE: Badge = { count: 0, reports: 0, reportGame: null, version: 0 };
let badge = NONE;
const listeners = new Set<() => void>();
const set = (count: number, reports: number, reportGame: string | null, news = true) => {
  if (!news && count === badge.count && reports === badge.reports && reportGame === badge.reportGame) return;
  badge = { count, reports, reportGame, version: badge.version + (news ? 1 : 0) };
  listeners.forEach((fn) => fn());
};
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const useBadge = () => useSyncExternalStore(subscribe, () => badge, () => NONE);
export const badgeNow = () => badge.count;

let who: string | null = null, users = 0, stop: (() => void) | null = null, refresh: () => void = () => {}, follows: () => void = () => {};
/** Something was read: count again. */
export const chatsChanged = () => refresh();
/** A report was handled: count again. */
export const reportsChanged = () => refresh();
/** Reports opened since the last count: by the message, or by the report itself. */
let opened: { message?: number; flag?: number; concern?: number }[] = [];
/** You've opened a report, or arrived at a message that may have one: its notice is read. Nothing for anyone who has none. */
export const reportSeen = (what: { message?: number; flag?: number; concern?: number }) => { opened.push(what); refresh(); };
/** A chat was followed or unfollowed: count again, and watch the new set. */
export const followsChanged = () => { follows(); refresh(); };

function start(me: string): () => void {
  const db = browserClient();
  if (!db) return () => {};
  let over = false, first = true, timer: ReturnType<typeof setTimeout> | undefined, line: RealtimeChannel | null = null, watching = '';
  /** Unread notices of reports, once the ones just opened are read. */
  const readReports = async (): Promise<{ n: number; game: string | null } | null> => {
    const { data, error } = await db.from('inbox').select('id, game_id, payload').eq('profile_id', me).in('type', REPORTS).is('read_at', null).order('id', { ascending: false }).limit(200);
    if (error) return null;
    const just = opened;
    opened = [];
    const rows = (data ?? []) as { id: number; game_id: string | null; payload: { message?: number; flag?: number; concern?: number } | null }[];
    const read = rows.filter((x) => just.some((o) => (o.concern ? o.concern === x.payload?.concern : o.flag ? o.flag === x.payload?.flag : o.message !== undefined && o.message === x.payload?.message)));
    if (read.length) await db.from('inbox').update({ read_at: new Date().toISOString() }).in('id', read.map((x) => x.id));
    const left = rows.filter((x) => !read.includes(x));
    return { n: left.length, game: left[0]?.game_id ?? null };
  };
  /** `heard`: something says there's news, whatever the number does. */
  const count = async (all = true, heard = true) => {
    const [r, reports] = await Promise.all([myChatCounts(db).catch(() => null), all ? readReports().catch(() => null) : null]);
    // One that couldn't be read keeps the number it had.
    if (over || !(r?.ok || reports !== null)) return;
    const total = r?.ok ? r.data.total : badge.count, n = reports ? reports.n : badge.reports;
    set(total, n, reports ? reports.game : badge.reportGame, heard || (!first && (total !== badge.count || n !== badge.reports)));
    first = false;
  };
  const soon = () => { clearTimeout(timer); timer = setTimeout(() => count(), SOON_MS); };
  const watch = async () => {
    const { data, error } = await db.from('chat_thread_marks').select('thread_key').in('follow', ['self', 'auto']).not('thread_key', 'is', null)
      .order('updated_at', { ascending: false }).limit(WATCHED);
    if (over || error) return;
    const keys = [...new Set((data ?? []).map((r) => r.thread_key as string))].sort().join(',');
    if (line && keys === watching) return;
    if (line) db.removeChannel(line);
    watching = keys;
    line = db.channel(`badge:${me}:${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_mentions', filter: `profile_id=eq.${me}` }, soon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'inbox', filter: `profile_id=eq.${me}` }, soon);
    if (keys) line.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `thread_key=in.(${keys})` }, soon);
    line.subscribe();
  };
  const again = () => { if (document.visibilityState === 'visible') { count(); watch(); } };
  let polls = 0;
  const poll = setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    polls += 1;
    if (polls % ALL_EVERY === 0) again(); else count(false, false);
  }, POLL_MS);
  document.addEventListener('visibilitychange', again);
  refresh = soon;
  follows = () => { watch(); };
  count(true, false);
  watch();
  return () => {
    over = true;
    clearTimeout(timer);
    clearInterval(poll);
    document.removeEventListener('visibilitychange', again);
    if (line) db.removeChannel(line);
    refresh = follows = () => {};
  };
}

/** Who's signed in, by id only (undefined while looking). The header needs no more, so it asks for no more. */
export function useMyId(): string | null | undefined {
  const [id, setId] = useState<string | null | undefined>(undefined);
  const view = useViewAsSetting();
  useEffect(() => {
    const db = browserClient();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- no database on this copy of the site: signed out
    if (!db) { setId(null); return; }
    let gone = false;
    db.auth.getSession().then(({ data }) => { if (!gone) setId(data.session?.user.id ?? null); }, () => { if (!gone) setId(null); });
    const { data: sub } = db.auth.onAuthStateChange((_event, session) => setId(session?.user.id ?? null));
    return () => { gone = true; sub.subscription.unsubscribe(); };
  }, []);
  // A moderator seeing the site as a visitor.
  return id && view === 'visitor' ? null : id;
}

/** Keeps the number live while a header is on the page. */
export function useBadgeLive(me: string | null | undefined) {
  useEffect(() => {
    if (!me) return;
    if (who !== me) { stop?.(); stop = null; who = me; }
    users += 1;
    stop ??= start(me);
    return () => {
      users -= 1;
      // The next page's header may be about to take over: only stop if none does.
      setTimeout(() => { if (users === 0) { stop?.(); stop = null; who = null; } }, 1000);
    };
  }, [me]);
  useEffect(() => { if (me === null && (badge.count || badge.reports)) set(0, 0, null); }, [me]);
}
