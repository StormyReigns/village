'use client';

import { browserClient } from '@/lib/supabase/browser';
import { isPostThread, myChats, placeArgs, type ChatRef } from '@/lib/chat-data';
import { crumbs, forumHref, forumPath, MAIN_CHAT, splitPost } from '@/lib/forum';
import { joinSame, listChats, type ListedChat } from '@/lib/my-chats';
import { findCards, findThing, firstLine, nameRefs, type Thing } from '@/components/forum/linked';
import { mentionsIn } from '@/lib/refs';
import { knownName, lookUp } from './people';
import { readMentions } from './useReading';

// Reads "Your chats" (YourChats.tsx): the list, then in a few questions for all of them at once, what each is called and
// its latest words.

export interface ChatRow extends ListedChat {
  title: string;
  /** Where it lives, from the outside in: Village › Ocarina of Time › Help. */
  path: (gameName: (id: string) => string) => string[];
  /** "Kestrel: Third waterfall, behind the statue." */
  line: string;
  href: string;
}
type Row = Record<string, unknown>;

const MAX = 60;
const LINE = 'id, body, spoiler, kind, attachments, created_at, topic:chat_topics(key, name), author:profiles!chat_messages_author_id_fkey(username, display_name)';

export async function loadYourChats(me: string): Promise<ChatRow[]> {
  const db = browserClient();
  if (!db) throw new Error('offline');
  const [mine, mentions] = await Promise.all([myChats(db, MAX), readMentions(true)]);
  if (!mine.ok) throw new Error(mine.error);
  const known = new Set(mine.data.map((c) => c.ref.thread));
  const listed = listChats(mine.data, mentions).slice(0, MAX);

  // What each is about. Entries are read a game at a time; the few others one by one. One that can't be read now still
  // shows, without its name.
  const cards = new Map<string, string[]>();
  for (const { ref: { place, thread } } of listed) if (place.scope === 'game' && thread?.startsWith('card:')) cards.set(place.game, [...(cards.get(place.game) ?? []), thread.slice(5)]);
  const things = new Map<string, Thing | null>();
  const name = (game: string, key: string) => `${game}|${key}`;
  await Promise.all([
    ...[...cards].map(async ([game, ids]) => { for (const t of await findCards(game, ids).catch(() => [])) things.set(name(game, t.key), t); }),
    ...listed.map(async ({ ref: { place, thread } }) => {
      if (place.scope !== 'game' || !thread || thread.startsWith('card:') || isPostThread(thread)) return;
      things.set(name(place.game, thread), await findThing({ game: place.game, key: thread }).catch(() => null));
    }),
    // A chat you're only tagged in: its newest message, as my_chats gives for the others.
    ...listed.filter((c) => !known.has(c.ref.thread)).slice(0, 10).map(async (c) => {
      const { p_scope, p_game } = placeArgs(c.ref.place);
      const { data } = await db.rpc('chat_thread_rows', { p_scope, p_game, p_key: c.ref.thread }).select('id, created_at').is('removed_at', null).order('id', { ascending: false }).limit(1);
      const newest = (data as Row[] | null)?.[0];
      if (newest) { c.lastId = Number(newest.id); c.lastAt = newest.created_at as string; }
    }),
  ]);
  const thingOf = (r: ChatRef) => (r.place.scope === 'game' && r.thread ? things.get(name(r.place.game, r.thread)) ?? null : null);
  const list = joinSame(listed, (r) => { const t = thingOf(r); return t && t.key !== r.thread ? { ...r, thread: t.key } : r; });
  // Under the name its chat has now, too.
  for (const t of [...things.values()]) if (t) things.set(name(t.game, t.key), t);

  // Their latest words, and the posts' own first messages for their titles.
  const ids = new Set<number>();
  for (const c of list) { if (c.lastId) ids.add(c.lastId); if (isPostThread(c.ref.thread)) ids.add(Number(c.ref.thread.slice(5))); }
  const words = new Map<number, Row>();
  if (ids.size) {
    const { data, error } = await db.from('chat_messages').select(LINE).in('id', [...ids]).is('removed_at', null);
    if (error) throw new Error(error.message);
    for (const r of (data ?? []) as unknown as Row[]) words.set(r.id as number, r);
  }

  // Whoever and whatever those words tag, by name.
  const latest = list.flatMap((c) => { const w = c.lastId ? words.get(c.lastId) : undefined; return w && !w.spoiler ? [w.body as string] : []; });
  await nameRefs(latest);
  await lookUp(list.flatMap((c) => mentionsIn((c.lastId && (words.get(c.lastId)?.body as string)) || '')).filter((id) => id !== me));
  const person = (id: string) => (id === me ? 'you' : knownName(id) ?? 'someone');

  return list.map((c) => {
    const { place, thread } = c.ref, thing = thingOf(c.ref);
    const root = isPostThread(thread) ? words.get(Number(thread.slice(5))) : undefined;
    const last = c.lastId ? words.get(c.lastId) : undefined, by = last?.author as Row | null | undefined;
    const said = last ? firstLine({ body: last.body as string, spoiler: Boolean(last.spoiler), pictures: Array.isArray(last.attachments) ? last.attachments.length : 0 }, person) : '';
    return {
      ...c,
      title: !thread ? (place.scope === 'game' ? 'Workshop chat' : 'Main chat') : isPostThread(thread) ? (root ? splitPost(root.body as string).title : 'A removed post') : thing?.title ?? 'Something no longer here',
      path: (gameName) => [...crumbs(place, place.scope === 'game' ? gameName(place.game) : null, root?.topic as { key: string; name: string } | null).map((x) => x.label), ...(thing?.page ? [thing.page.title] : [])],
      line: last?.kind === 'system' ? said || 'An update changed' : said && by ? `${(by.display_name as string) || (by.username as string)}: ${said}` : said,
      href: thread || place.scope === 'game' ? forumHref(place, { chat: thread ?? MAIN_CHAT }) : forumPath(place),
    };
  });
}
