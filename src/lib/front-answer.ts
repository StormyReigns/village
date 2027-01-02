import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { listed } from '@/data/games';
import { getApp } from './app-data';
import { LIST } from './early-chat';
import { splitPost } from './forum';
import { entryChatAsked, isRoot, readEntryChats, readFeed, trimFeed, type EntryChat, type Front, type Row } from './front';
import { getGames } from './games-data';
import { chatPicks, FEED, feedAfter, feedCandidates, type FeedPart, type FeedThread } from './home-feed';
import { pinnedPosts, recentBuilds } from './home-data';
import { VILLAGE_HOSTS } from './links';
import type { SharedAnswer } from './my-map';
import type { SharedAnswer as SheetAnswer } from './player-sheets';
import { chatHolds, holdsOf } from './post-holds';
import { refsIn } from './refs';
import { splitStep } from './text-refs';
import { draftThing, mapThing, refKey, sheetThing, slimThing, thingIn, type Thing, type ThingRef } from './things';
import { draftThread, type ThreadKey } from './threads';
import { readDetails } from './video-details';

// The front page's conversations for everyone signed out, in one answer (Build 90, docs/home.md, "What a post holds"; docs/database-use.md,
// "Signed out"): the posts a feed could start with, or a part of what comes after them (Build 92), their latest words, and the facts each thing they hold needs, so a reader's browser asks the
// database nothing. What an entry's card says comes from the app's own kept copy. Anything that can't be read fails the whole answer.

const got = <T>({ data, error }: { data: T; error: unknown }) => { if (error) throw error; return data; };
/** Chats asked about at once: their keys go in the address. */
const KEYS = 100;

/** Null: there's no such part. */
export async function frontAnswer(db: SupabaseClient, host: string, part?: FeedPart): Promise<Front | null> {
  const games = listed(await getGames()).map((g) => g.id), hosts = [...VILLAGE_HOSTS, host];
  if (part?.game && !games.includes(part.game)) return null;
  const [pins, builds, talked, ...apps] = await Promise.all([pinnedPosts(), part ? [] : recentBuilds(games), part ? [] : readEntryChats(db), ...games.map((g) => getApp(g))]);
  const pagesOf = new Map(games.map((g, i) => [g, apps[i]]));

  const list = got(await db.rpc(LIST, { p_scope: 'games' }, { get: true })) as { posts: Row[]; names: unknown[] };
  const threads = list.posts.map((p): FeedThread & { row: Row } => ({
    id: p.id as number, title: splitPost(p.body as string).title, place: { scope: p.scope as string, game: (p.game_id as string) ?? undefined }, author: p.author as { id: string },
    spoiler: Boolean(p.spoiler), replies: p.replies as number, reactions: p.reactions as number, lastAt: p.last_at as string, row: p,
  }));
  const after = feedAfter(threads, pins, games, part?.game), from = part ? (part.page - 1) * FEED.rows : 0;
  const posts = (part ? after.slice(from, from + FEED.rows) : feedCandidates(threads, pins, games)).map((t) => t.row);
  // Only of entries the app's own copy has and doesn't hide: that's where their pictures come from.
  const entryOf = (c: EntryChat) => { const pages = pagesOf.get(c.game_id), t = pages && thingIn(pages, { game: c.game_id, key: `card:${c.card}` }); return t?.entry?.spoiler ? null : t; };
  const chats = chatPicks(talked.filter(entryOf).map((c) => ({ id: c.id, title: c.name, place: { scope: 'game', game: c.game_id }, author: c.author, replies: c.replies, reactions: 0, lastAt: c.last_at, chat: c })), games).map((t) => t.chat);
  const tagged = posts.filter((p) => !p.spoiler).map((p) => p.body as string).join();
  // Nothing in a spoiler post is shown, so nothing in one is sent.
  const rows = trimFeed(await readFeed(db, [...posts.filter((p) => !p.spoiler).map((p) => ({ thread: `post:${p.id}`, id: p.id as number })), ...chats.map(entryChatAsked)]));

  // What they point at, and the videos placed in them.
  const wanted = new Map<string, ThingRef>(), videoIds = new Set<string>();
  const want = (r: ThingRef) => { if (pagesOf.has(r.game)) wanted.set(refKey(r), r); };
  for (const p of posts) if (!p.spoiler) for (const r of refsIn(p.body as string)) want({ game: r.game, key: r.key as ThreadKey });
  for (const c of chats) want({ game: c.game_id, key: `card:${c.card}` });
  for (const r of rows) {
    for (const ref of refsIn(r.body as string)) want({ game: ref.game, key: ref.key as ThreadKey });
    if (!isRoot(r)) continue;
    const all = holdsOf({ body: r.body as string, pictures: (r.attachments as unknown[] | null)?.length ?? 0, poll: Boolean(r.poll) }, hosts), [hold] = r.root ? chatHolds(all) : all;
    if (hold?.kind === 'card') want(hold.ref);
    if (hold?.kind === 'video' && !hold.url) videoIds.add(hold.video.id);
  }

  const keys = [...new Set(builds.flatMap((b) => {
    const slug = (b.card as { slug?: string } | null)?.slug, card = slug && pagesOf.get(b.game_id)?.flatMap((p) => p.blocks).find((x) => x.id === b.block_key)?.entries.find((e) => e.id === slug)?.ref?.card;
    return [`draft:${b.id}`, ...(card ? [`card:${card}`] : [])];
  }))];
  const [things, details, ...said] = await Promise.all([
    Promise.all([...wanted].map(async ([key, r]) => [key, await thingOf(db, pagesOf.get(r.game)!, r)] as const)),
    videoIds.size ? readDetails(db, [...videoIds]) : null,
    ...Array.from({ length: Math.ceil(keys.length / KEYS) }, (_, i) => db.from('chat_messages').select('thread_key').in('thread_key', keys.slice(i * KEYS, (i + 1) * KEYS)).eq('kind', 'chat').is('removed_at', null).limit(1000)),
  ]);
  if (details?.error) throw details.error;
  const talk: Record<string, number> = {};
  for (const part of said) for (const r of got(part) ?? []) talk[r.thread_key as string] = (talk[r.thread_key as string] ?? 0) + 1;
  return {
    list: { posts: posts.map((p) => (p.spoiler ? { ...p, body: splitPost(p.body as string).title } : p)), topics: [], names: (list.names as { card: string }[]).filter((n) => tagged.includes(n.card)) }, rows, talk, ...(part ? {} : { chats }),
    more: after.length > (part ? from + FEED.rows : 0),
    things: Object.fromEntries(things.flatMap(([key, t]) => (t === undefined ? [] : [[key, t && slimThing(t)]]))),
    videos: Object.fromEntries([...videoIds].map((id) => { const v = details!.by.get(id); return [id, v?.ok ? v : null]; })),
  };
}

/** One thing, as linked.ts reads it in a browser, from the app's kept copy; only an update, a player's map and a sheet ask the database. */
async function thingOf(db: SupabaseClient, pages: Awaited<ReturnType<typeof getApp>>, r: ThingRef): Promise<Thing | null | undefined> {
  const here = thingIn(pages, r);
  if (here !== undefined || !('key' in r)) return here;
  const { key } = splitStep(r.key), cut = key.indexOf(':'), kind = key.slice(0, cut), id = key.slice(cut + 1);
  if (kind === 'map') return mapThing(r.game, r.key, got(await db.rpc('shared_map', { p_map: id })) as SharedAnswer | null);
  if (kind === 'sheet') return sheetThing(r.game, r.key, got(await db.rpc('shared_sheet', { p_id: id })) as SheetAnswer | null);
  if (kind !== 'draft') return null;
  const d = got(await db.from('drafts').select('id, game_id, card_id, block_key, title, action, status').eq('id', id).maybeSingle()) as Row | null;
  if (!d || d.game_id !== r.game || d.status === 'removed') return null;
  const home = draftThread({ id, cardId: (d.card_id as string) ?? null, action: (d.action as string) ?? undefined, status: d.status as string, blockKey: d.block_key as string });
  if (home !== r.key) return thingIn(pages, { game: r.game, key: home }) ?? null;
  const at = !d.action || d.action === 'edit' ? thingIn(pages, { game: r.game, key: `block:${d.block_key}` }) : null;
  return draftThing(r.game, r.key, { id, title: d.title as string }, at ?? null);
}
