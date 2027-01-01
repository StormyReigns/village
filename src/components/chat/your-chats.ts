'use client';

import { browserClient } from '@/lib/supabase/browser';
import { isPostThread, myChats, placeOf, type ChatRef, type ChatSays, type MyChat } from '@/lib/chat-data';
import { forumHref, forumPath, MAIN_CHAT, splitPost, whereSaid } from '@/lib/forum';
import { joinSame, listChats, refId, type ListedChat } from '@/lib/my-chats';
import { findCards, findThing, firstLine, learnNames, nameRefs, type Thing } from '@/components/forum/linked';
import type { ThreadKey } from '@/lib/threads';
import { mentionsIn } from '@/lib/refs';
import { knownName, learn, lookUp, toPerson } from './people';
import { readMentions } from './useReading';

// Reads "Yours" on the forum home (forum/ForumsHome.tsx): the list with what each is called and its latest words, in one
// question (my_chats, 20270130000000_forum_list.sql), and the messages that tag you or that you saved.

export interface ChatRow extends ListedChat {
  title: string;
  /** Where it lives, from the outside in: Ocarina of Time › Help. */
  path: (gameName: (id: string) => string) => string[];
  /** "Kestrel: Third waterfall, behind the statue." */
  line: string;
  href: string;
}
type Row = Record<string, unknown>;

const MAX = 60;
const LINE = 'id, body, spoiler, kind, attachments, created_at, topic:chat_topics(key, name), author:profiles!chat_messages_author_id_fkey(username, display_name)';

const thingName = (game: string, key: string) => `${game}|${key}`;
/** What each chat is about. Entries are read a game at a time; the few others one by one. One that can't be read now still
 *  shows, without its name. */
async function thingsOf(refs: ChatRef[]): Promise<Map<string, Thing | null>> {
  const cards = new Map<string, Set<string>>(), others = new Map<string, { game: string; key: string }>(), things = new Map<string, Thing | null>();
  for (const { place, thread } of refs) {
    if (place.scope !== 'game' || !thread || thread.startsWith('post:')) continue;
    if (thread.startsWith('card:')) cards.set(place.game, (cards.get(place.game) ?? new Set()).add(thread.slice(5)));
    else others.set(thingName(place.game, thread), { game: place.game, key: thread });
  }
  await Promise.all([
    ...[...cards].map(async ([game, ids]) => { for (const t of await findCards(game, [...ids]).catch(() => [])) things.set(thingName(game, t.key), t); }),
    ...[...others].map(async ([name, r]) => { things.set(name, await findThing(r as { game: string; key: ThreadKey }).catch(() => null)); }),
  ]);
  return things;
}

export async function loadYourChats(me: string): Promise<ChatRow[]> {
  const db = browserClient();
  if (!db) throw new Error('offline');
  // One question for everything a line says: what each chat is about, its latest words, and the names those tag.
  const mine = await myChats(db, MAX);
  if (!mine.ok) throw new Error(mine.error);
  const asked = (c: MyChat) => c.says.looked || !c.ref.thread || isPostThread(c.ref.thread);
  learnNames(mine.data.flatMap((c) => c.says.names?.cards ?? []));
  learn(mine.data.flatMap((c) => c.says.names?.people ?? []).map(toPerson));
  const open = mine.data.flatMap(({ says: { last } }) => (last && !last.spoiler ? [last.body] : []));
  // Nearly always there's nothing left to ask: only a chat about a shared map or a sheet, or a tag of something other than an entry.
  const [things] = await Promise.all([thingsOf(mine.data.filter((c) => !asked(c)).map((c) => c.ref)), nameRefs(open), lookUp(open.flatMap(mentionsIn).filter((id) => id !== me))]);
  const person = (id: string) => (id === me ? 'you' : knownName(id) ?? 'someone');

  // By the chat each is in now, and its newest message: two that turn out to be the same chat become one.
  const about = new Map<string, { title: string | null; page: string | null }>(), root = new Map<string, ChatSays['root']>(), last = new Map<number, ChatSays['last']>();
  const home = new Map<string, ChatRef>();
  for (const c of mine.data) {
    const thing = asked(c) ? null : things.get(thingName((c.ref.place as { game: string }).game, c.ref.thread!)) ?? null;
    const ref = { ...c.ref, thread: (asked(c) ? c.says.home : thing?.key) ?? c.ref.thread }, id = refId(ref);
    home.set(refId(c.ref), ref);
    about.set(id, asked(c) ? c.says : { title: thing?.title ?? null, page: thing?.page?.title ?? null });
    root.set(id, c.says.root);
    if (c.lastId) last.set(c.lastId, c.says.last);
  }
  return joinSame(listChats(mine.data), (r) => home.get(refId(r))!).map((c) => {
    const { place, thread } = c.ref, is = about.get(refId(c.ref)), post = root.get(refId(c.ref)), said = c.lastId ? last.get(c.lastId) : null;
    const line = said ? firstLine(said, person) : '';
    return {
      ...c,
      title: !thread ? (place.scope === 'game' ? 'Workshop chat' : 'Main chat') : isPostThread(thread) ? (post ? splitPost(post.body).title : 'A removed post') : is?.title ?? 'Something no longer here',
      path: (gameName) => [...whereSaid(place, place.scope === 'game' ? gameName(place.game) : null, post?.topic ?? null), ...(is?.page ? [is.page] : [])],
      line: said?.kind === 'system' ? line || 'An update changed' : line && said?.by ? `${said.by}: ${line}` : line,
      href: thread || place.scope === 'game' ? forumHref(place, { chat: thread ?? MAIN_CHAT }) : forumPath(place),
    };
  });
}

// One message of a chat: what tags you, what you saved -------------------------------------------------------------------------------------------------------

export interface MessageRow {
  id: number; /** When it was saved, or said. */ at: string;
  /** A post by its title, anything else by its first line. */
  words: string; /** Who wrote it. */ by: string;
  path: ChatRow['path']; /** Its chat, at this message. */ href: string;
  /** A tag you haven't read yet. */ fresh?: boolean;
}
interface Said { at: string; m: Row; fresh?: boolean }
const PLACED = `${LINE}, scope, game_id, thread_key, linked_draft_id`;

/** Your saved messages, the newest saved first, each with where it was said. One that was removed since isn't here. */
export async function loadSaved(me: string): Promise<MessageRow[]> {
  const db = browserClient();
  if (!db) throw new Error('offline');
  const { data, error } = await db.from('chat_saves').select(`created_at, message:chat_messages!inner(${PLACED})`)
    .eq('profile_id', me).is('message.removed_at', null).order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return messageRows(db, me, ((data ?? []) as unknown as { created_at: string; message: Row }[]).map((r) => ({ at: r.created_at, m: r.message })));
}

/** The messages that tag you, the newest first, read or not. One that was removed since isn't here. */
export async function loadTagged(me: string): Promise<MessageRow[]> {
  const db = browserClient();
  if (!db) throw new Error('offline');
  const tags = (await readMentions(true, 'tag')).filter((t) => t.why === 'tag').slice(0, MAX);
  if (!tags.length) return [];
  const { data, error } = await db.from('chat_messages').select(PLACED).in('id', tags.map((t) => t.messageId)).is('removed_at', null);
  if (error) throw new Error(error.message);
  const found = new Map(((data ?? []) as unknown as Row[]).map((m) => [Number(m.id), m]));
  return messageRows(db, me, tags.flatMap((t) => { const m = found.get(t.messageId); return m ? [{ at: m.created_at as string, m, fresh: !t.read }] : []; }));
}

/** Each with who said it and where, by the names things have now. */
async function messageRows(db: NonNullable<ReturnType<typeof browserClient>>, me: string, said: Said[]): Promise<MessageRow[]> {
  const list = said.flatMap(({ at, m, fresh }) => {
    const place = placeOf(m.scope as string, (m.game_id as string) ?? null);
    const thread = (m.thread_key as string) ?? (m.linked_draft_id ? `draft:${m.linked_draft_id}` : null);
    return place ? [{ at, fresh, m, ref: { place, thread } as ChatRef }] : [];
  });
  const open = list.filter((x) => !x.m.spoiler).map((x) => x.m.body as string);
  const roots = [...new Set(list.flatMap(({ ref: { thread } }) => (isPostThread(thread) ? [Number(thread.slice(5))] : [])))];
  const [things, posts] = await Promise.all([
    thingsOf(list.map((x) => x.ref)),
    roots.length ? db.from('chat_messages').select('id, body, topic:chat_topics(key, name)').in('id', roots).is('removed_at', null) : null,
    nameRefs(open),
    lookUp(open.flatMap(mentionsIn).filter((id) => id !== me)),
  ]);
  const rootOf = new Map(((posts?.data ?? []) as unknown as Row[]).map((r) => [`post:${r.id}`, r]));
  const person = (id: string) => (id === me ? 'you' : knownName(id) ?? 'someone');
  return list.map(({ at, fresh, m, ref: { place, thread } }) => {
    const id = Number(m.id), post = thread === `post:${id}`, root = isPostThread(thread) ? rootOf.get(thread) : undefined;
    const thing = place.scope === 'game' && thread ? things.get(thingName(place.game, thread)) : null, by = m.author as Row | null;
    // The post it answers, or what the chat is about; a spoiler entry isn't named.
    const chat = post ? [] : isPostThread(thread) ? [root ? splitPost(root.body as string).title : 'A removed post'] : !thread ? ['Workshop chat'] : [thing?.entry?.spoiler ? 'A spoiler entry' : thing?.title ?? 'Something no longer here'];
    return {
      id, at, fresh, by: (by?.display_name as string) || (by?.username as string) || 'A villager',
      words: post ? splitPost(m.body as string).title : firstLine({ body: m.body as string, spoiler: Boolean(m.spoiler), pictures: Array.isArray(m.attachments) ? m.attachments.length : 0 }, person),
      path: (gameName) => [...whereSaid(place, place.scope === 'game' ? gameName(place.game) : null, root?.topic as { key: string; name: string } | null), ...chat],
      // An update's chat may have moved to its entry since: its message's own address finds where it is now.
      href: isPostThread(thread) ? forumHref(place, { chat: thread, msg: id }) : forumHref(place, { msg: id }),
    };
  });
}
