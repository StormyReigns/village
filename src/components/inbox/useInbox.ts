'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { catchUp } from '@/lib/catch-up';
import { browserClient } from '@/lib/supabase/browser';
import { missingTable } from '@/lib/questions';
import { mentionsIn, plainRefs } from '@/lib/refs';
import { useGames } from '@/components/GamesProvider';
import { INBOX_COLUMNS, REPORTS, isMention, isReport, mentionItem, toInboxItem, type InboxContext, type InboxItem, type Plain } from '@/lib/inbox';
import { useVillager } from '../useVillager';

type Row = Record<string, unknown>;
/** The newest tag or reply seen in the inbox on this device (mentionItem). */
const SEEN = 'village:inbox:mentions-seen';
const seenMention = () => { try { return Number(localStorage.getItem(SEEN)) || 0; } catch { return 0; } };
const seeMentions = (ids: number[]) => {
  const newest = Math.max(0, ...ids.filter((id) => id < 0).map((id) => -id));
  try { if (newest > seenMention()) localStorage.setItem(SEEN, String(newest)); } catch { /* it stays new on this device */ }
};
const emptyCtx = (): InboxContext => ({ questions: new Map(), messages: new Map(), people: new Map(), games: new Map() });

/**
 * Your inbox, kept live: the newest `size` items, and what's needed to describe them (the words of
 * questions and messages, people's names). `items` is null while signed out, or before the inbox
 * SQL has been run. The bell and the inbox page each use one.
 */
export function useInbox(size: number) {
  const me = useVillager();
  const meId = me?.id ?? null;
  const [items, setItems] = useState<InboxItem[] | null>(null);
  const [ctx, setCtx] = useState<InboxContext>(emptyCtx);
  // True when there may be older items than the ones loaded.
  const [more, setMore] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Cleared but not deleted yet (there's a moment to undo): a reload mustn't bring them back.
  const hidden = useRef<Set<number>>(new Set());

  const load = useCallback(async () => {
    const db = browserClient();
    if (!db || !meId) { setItems(null); return; }
    const [{ data, error }, tags] = await Promise.all([
      db.from('inbox').select(INBOX_COLUMNS).eq('profile_id', meId).order('created_at', { ascending: false }).limit(size + 1),
      // Tags and replies in any chat (Build 29).
      db.from('chat_mentions').select('message_id, why, game_id, read_at, created_at').eq('profile_id', meId).order('created_at', { ascending: false }).limit(size + 1),
    ]);
    if (error) { if (missingTable(error)) setItems(null); return; }
    const seen = seenMention();
    const rows = [...((data ?? []) as Row[]).map(toInboxItem), ...((tags.data ?? []) as Row[]).map((r) => mentionItem(r, seen))]
      .filter((x) => !hidden.current.has(x.id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const list = rows.slice(0, size);
    setMore(rows.length > size);
    setItems(list);

    // What the items point at. Inbox items carry ids, not words, so removed things don't linger.
    const ids = (type: string, key: string) => [...new Set(list.filter((x) => x.type === type && x.payload[key] != null).map((x) => String(x.payload[key])))];
    const questionIds = ids('question_answered', 'question');
    const messageIds = [...ids('mention', 'message'), ...ids('report_new', 'message'), ...ids('chat_reply', 'message'), ...ids('draft_activity', 'message')].map(Number).filter(Boolean);
    const [q, m] = await Promise.all([
      questionIds.length ? db.from('questions').select('id, body, spoiler, reply').in('id', questionIds) : null,
      messageIds.length ? db.from('chat_messages').select('id, body, spoiler, author_id, author:profiles!chat_messages_author_id_fkey(username, display_name)').in('id', messageIds) : null,
    ]);
    const next = emptyCtx();
    for (const r of (q?.data ?? []) as Row[]) next.questions.set(r.id as string, { body: r.body as string, spoiler: Boolean(r.spoiler), reply: (r.reply as string) ?? null });
    for (const r of (m?.data ?? []) as Row[]) next.messages.set(Number(r.id), { body: r.body as string, spoiler: Boolean(r.spoiler) });
    // Who tagged you is the message's author; the mention itself doesn't say.
    const by = new Map(((m?.data ?? []) as Row[]).map((r) => [Number(r.id), r.author_id]));
    for (const x of list) if (isMention(x)) x.payload.by = by.get(Number(x.payload.message));
    // Names: whoever the items are from, and anyone a quoted message mentions.
    const people = new Set<string>();
    for (const x of list) if (typeof x.payload.by === 'string') people.add(x.payload.by);
    for (const v of next.messages.values()) for (const id of mentionsIn(v.body)) people.add(id);
    // Whoever wrote those messages came with them (Build 77): often that's everyone.
    for (const r of (m?.data ?? []) as Row[]) {
      const a = r.author as Row | null | undefined;
      if (a && people.delete(r.author_id as string)) next.people.set(r.author_id as string, (a.display_name as string) || (a.username as string));
    }
    if (people.size) {
      const p = await db.from('profiles').select('id, username, display_name').in('id', [...people]);
      for (const r of (p.data ?? []) as Row[]) next.people.set(r.id as string, (r.display_name as string) || (r.username as string));
    }
    setCtx(next);
  }, [meId, size]);

  useEffect(() => {
    const db = browserClient();
    if (!db || !meId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- signed out: no inbox
      setItems(null);
      return;
    }
    load().catch(() => {});
    // New items, and activity counting up on one (an update), both reload. Marking a batch read
    // sends many updates at once, so reloads wait a moment and run once.
    const soon = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => { load().catch(() => {}); }, 400);
    };
    const back = catchUp(soon);
    const ch = db.channel(`inbox:${meId}:${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'inbox', filter: `profile_id=eq.${meId}` }, soon)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'inbox', filter: `profile_id=eq.${meId}` }, soon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_mentions', filter: `profile_id=eq.${meId}` }, soon)
      .subscribe(back.heard);
    return () => { back.stop(); db.removeChannel(ch); if (timer.current) clearTimeout(timer.current); };
  }, [meId, load]);

  /** Marks everything unread as read, but for reports, which wait until they're opened or handled. Returns the ids. */
  const markAllRead = useCallback(async () => {
    const unread = items?.filter((x) => !x.readAt && !isReport(x)).map((x) => x.id) ?? [];
    if (!unread.length || !meId) return unread;
    const now = new Date().toISOString();
    seeMentions(unread);
    setItems((list) => list?.map((x) => (x.readAt || isReport(x) ? x : { ...x, readAt: now })) ?? list);
    await browserClient()?.from('inbox').update({ read_at: now }).eq('profile_id', meId).not('type', 'in', `(${REPORTS.join(',')})`).is('read_at', null);
    return unread;
  }, [items, meId]);

  /** Marks these items read. */
  const markRead = useCallback(async (ids: number[]) => {
    if (!ids.length) return;
    const now = new Date().toISOString(), set = new Set(ids);
    seeMentions(ids);
    setItems((list) => list?.map((x) => (set.has(x.id) && !x.readAt ? { ...x, readAt: now } : x)) ?? list);
    const news = ids.filter((id) => id > 0);
    if (news.length) await browserClient()?.from('inbox').update({ read_at: now }).in('id', news).is('read_at', null);
  }, []);

  const setRead = useCallback(async (id: number, read: boolean) => {
    const at = read ? new Date().toISOString() : null;
    setItems((list) => list?.map((x) => (x.id === id ? { ...x, readAt: at } : x)) ?? list);
    await browserClient()?.from('inbox').update({ read_at: at }).eq('id', id);
  }, []);

  /** Takes an item out of the list now; `commit` deletes it for good, `undo` puts it back. */
  const hide = useCallback((id: number) => {
    const kept = items?.find((x) => x.id === id);
    hidden.current.add(id);
    setItems((list) => list?.filter((x) => x.id !== id) ?? list);
    return {
      commit: async () => { await browserClient()?.from('inbox').delete().eq('id', id); },
      undo: () => {
        hidden.current.delete(id);
        setItems((list) => (list && kept ? [...list, kept].sort((a, b) => b.createdAt.localeCompare(a.createdAt)) : list));
      },
    };
  }, [items]);

  /** A message's words as plain text, with #references and @mentions as names. */
  const plain: Plain = useCallback((body: string) =>
    plainRefs(body, (r) => r.key.split('.').pop()!.replace(/[-_]+/g, ' '), (id) => ctx.people.get(id) ?? 'someone').replace(/\s+/g, ' ').trim(), [ctx]);

  // Game names come from the games list (docs/games.md), so a game started yesterday is named too.
  const games = useGames();
  const named = useMemo(() => ({ ...ctx, games: new Map(games.map((g) => [g.id, g.shortTitle])) }), [ctx, games]);
  return { me, items, ctx: named, more, plain, markAllRead, markRead, setRead, hide, reload: load };
}
