'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Block, Entry, Page } from '@/data/pages';
import { browserClient } from '@/lib/supabase/browser';
import { avatarOf } from '@/lib/avatar';
import { pagesFromRows, type Row } from '@/lib/app-rows';
import { blockHref, draftHref, entryHref, stepHref } from '@/lib/chat-target';
import { findSpot, spotName, spotWords, walkthroughOf } from '@/lib/guides';
import { splitStep } from '@/lib/text-refs';
import { isPostThread, placeOf, type CameName, type Place } from '@/lib/chat-data';
import { crumbs, forumHref, MAIN_CHAT, splitPost } from '@/lib/forum';
import { blockThread, draftThread, entryThread, type ThreadKey } from '@/lib/threads';
import { ownHosts, withoutOwnLinks, type VillagePath } from '@/lib/links';
import { plainRefs, refsIn, type Ref } from '@/lib/refs';
import { gather, isNumber } from '@/lib/gather';
import { PageOffer, type OfferedDraft, type OfferedTalk, type Spot } from '@/lib/page-offer';
import { mapTitle, pinCount, sharedMapPath, type SharedAnswer } from '@/lib/my-map';
import { readSheet, rowCount, sharedSheetPath, type SharedAnswer as SheetAnswer } from '@/lib/player-sheets';
import type { WholeGame } from '@/components/useWholeGame';
import type { Person } from './usePosts';

// What a link in a chat points at (docs/forums.md, "Links are live cards"): an entry, a Block, an update or a message,
// in any game, read from the database when it shows, so a card always says what's there now. Anything removed or hidden
// since reads as null. Each answer is kept for half a minute, so a chat full of the same link asks once. A game's forum
// has most of it already and offers it (`useOffer`); what's left is asked for together, not card by card (Build 77).

/** Something with a chat of its own. */
export interface Thing {
  kind: 'entry' | 'block' | 'draft' | 'map' | 'sheet';
  game: string;
  /** Its one chat. */
  key: ThreadKey;
  title: string;
  /** Where it is in its game: its Page and Block. An update for something not there yet has neither. */
  page: Page | null;
  block: Block | null;
  entry: Entry | null;
  draftId: string | null;
  /** The thing itself, in the app (an update: in the Workshop). */
  href: string;
  /** What a card says under its name, when it's neither an entry nor a Block (a player's map or sheet). */
  note?: string;
  /** A walkthrough's step: what it says, shown after its name on a card. */
  line?: string;
}
/** What to look up: a chat's key, or an address in the app. */
export type ThingRef = { game: string; key: ThreadKey } | VillagePath;

const KEEP = 30_000;
const kept = new Map<string, { at: number; answer: Promise<unknown>; is?: unknown }>();
function once<T>(key: string, read: () => Promise<T>): Promise<T> {
  const had = kept.get(key);
  if (had && Date.now() - had.at < KEEP) return had.answer as Promise<T>;
  const answer = read();
  const row: { at: number; answer: Promise<unknown>; is?: unknown } = { at: Date.now(), answer };
  kept.set(key, row);
  answer.then((is) => { row.is = is; }, () => {});
  // A read that failed isn't an answer: the next one asks again.
  answer.catch(() => { if (kept.get(key)?.answer === answer) kept.delete(key); });
  return answer;
}

/** What was found, if it's in already: drawn at once, not a frame later. Undefined while it isn't, and for what's gone, which is asked about again. */
const had = <T,>(key: string) => (kept.get(key)?.is ?? undefined) as T | undefined;

const database = () => { const db = browserClient(); if (!db) throw new Error('offline'); return db; };
function rows<T = Row>({ data, error }: { data: unknown; error: { message: string } | null }): T[] {
  if (error) throw new Error(error.message);
  return (data ?? []) as T[];
}

/** What the forum on screen has: all of it once its game's entries are in (useWholeGame.ts), and its Blocks, updates and people as soon as those are. */
let offer: { game: string; whole: Promise<PageOffer | null> } | null = null;
/** Waits for it, so a line on screen first doesn't ask the database for what's on its way. */
async function offered(game: string): Promise<PageOffer | null> {
  const whole = offer?.game === game ? await offer.whole : null;
  return whole?.good(game) ? whole : null;
}
/** When a page's Pages first came: one Next kept and shows again is as old as it was. */
const came = new WeakMap<Page[], number>();
/** For half a minute from opening it, a game's forum answers for its own Pages, entries, newest updates and the people in them.
 *  `sent`: the Pages as the page sent them, whose age it goes by. `talk`: those last two, once they've loaded; null till then. */
export function useOffer(game: string, sent: Page[], { pages, state }: Pick<WholeGame, 'pages' | 'state'>, talk: OfferedTalk | null) {
  const give = useRef<((t: OfferedTalk) => void) | null>(null), wait = useRef<{ whole: Promise<PageOffer | null>; done: (o: PageOffer | null) => void } | null>(null);
  // Before the effects of the lines inside it, which ask at once.
  useLayoutEffect(() => {
    if (!came.has(sent)) came.set(sent, Date.now());
    const made = state === 'ready' ? new PageOffer(game, pages, new Promise((done) => { give.current = done; }), came.get(sent)) : null;
    // One wait for all of it, however often the page is sent again meanwhile.
    if (state === 'loading' && !wait.current) {
      let done!: (o: PageOffer | null) => void;
      wait.current = { whole: new Promise((d) => { done = d; }), done };
    }
    const mine = { game, whole: state === 'loading' ? wait.current!.whole : Promise.resolve(made) };
    offer = mine;
    // Whoever asked while the entries were on their way.
    if (state !== 'loading') { wait.current?.done(made); wait.current = null; }
    return () => { give.current?.({ drafts: [], people: [] }); if (offer === mine) offer = null; };
  }, [game, sent, pages, state]);
  useLayoutEffect(() => () => { wait.current?.done(null); wait.current = null; }, [game]);
  // New Pages (a server refresh) make a new offer, which waits for the same talk again. While the entries are still on their way it answers for the
  // rest, and an entry is asked of the database: the forum's list waits for its lines, and mustn't wait for every entry of the game.
  useEffect(() => {
    if (!talk) return;
    give.current?.(talk);
    if (state === 'loading') wait.current?.done(new PageOffer(game, pages, Promise.resolve(talk), came.get(sent)));
  }, [talk, game, sent, pages, state]);
}

/** A game's Pages and Blocks as they are now, without their entries. */
const shapeOf = (game: string) => once(`shape:${game}`, async () => {
  const db = database();
  const [p, b] = await Promise.all([
    db.from('app_pages').select('page_key, title, short, icon, tint, blurb').eq('game_id', game).order('position'),
    db.from('game_blocks').select('*').eq('game_id', game).not('page_key', 'is', null).order('position'),
  ]);
  return pagesFromRows(rows(p), rows(b), []);
});

/** A Block, bare, and its Page: from the page on screen, else the database. */
async function blockSpot(game: string, id: string): Promise<{ page: Page; block: Block } | null> {
  const here = (await offered(game))?.block(id);
  if (here) return here;
  const page = (await shapeOf(game)).find((p) => p.blocks.some((b) => b.id === id)), block = page?.blocks.find((b) => b.id === id);
  return page && block ? { page, block } : null;
}

const cardRows = (game: string, by: 'id' | 'slug', values: string[]) => database().from('card_pointers')
  .select('updated_at, card:cards!inner(id, game_id, block_key, slug, position), revision:card_revisions(id, content)')
  .eq('channel', 'stable').eq('card.game_id', game).in(`card.${by}`, values);
/** A game's cards, those asked for in the same moment together. */
const cardsOf = new Map<string, (id: string) => Promise<Row | null>>();
function cardRow(game: string, id: string) {
  let read = cardsOf.get(game);
  if (!read) cardsOf.set(game, read = gather(async (ids) => new Map(rows(await cardRows(game, 'id', ids)).map((r) => [(r.card as Row).id as string, r]))));
  return read(id);
}

/** Live entries by card, or by address name (which two Blocks may share), each on its Block. */
async function entriesBy(game: string, by: 'id' | 'slug', values: string[]): Promise<Spot[]> {
  const asked = by === 'id' ? Promise.all(values.map((id) => cardRow(game, id))).then((l) => l.filter((r): r is Row => Boolean(r))) : cardRows(game, by, values).then((r) => rows(r));
  // Its Blocks at the same time, unless the page on screen has them.
  const [found] = await Promise.all([asked, offered(game).then((here) => (here ? null : shapeOf(game)))]);
  const spots = await Promise.all(found.map((r) => blockSpot(game, (r.card as Row).block_key as string)));
  return found.flatMap((r, i) => {
    const spot = spots[i];
    if (!spot) return [];
    const { page, block: bare } = spot;
    const [filled] = pagesFromRows([{ page_key: 'x' }], [{ block_key: bare.id, page_key: 'x' }], [r]);
    const block = { ...bare, entries: filled.blocks[0].entries };
    return block.entries.map((entry) => ({ page, block, entry }));
  });
}

const entryThing = (game: string, { page, block, entry }: { page: Page; block: Block; entry: Entry }): Thing => ({
  kind: 'entry', game, key: entryThread(block.id, entry), title: entry.name, page, block, entry, draftId: null,
  href: entryHref(game, { page: page.id, block: block.id, slug: entry.id, type: block.type }),
});

/** A place in a walkthrough, as it's called and numbered now. One that was taken out since is its guide. */
function atStep(t: Thing | null, step: string | undefined): Thing | null {
  const sections = t?.entry && t.block?.type === 'guide' && step ? walkthroughOf(t.entry) : null;
  if (!t?.entry || !t.page || !t.block || !sections) return t;
  const spot = findSpot(sections, step!), place = { page: t.page.id, block: t.block.id, slug: t.entry.id, type: t.block.type };
  if (!spot) return { ...t, note: 'That step was taken out', href: `/g/${t.game}/${t.page.id}?e=${t.block.id}.${t.entry.id}` };
  return { ...t, title: spotName({ name: spot.name || t.entry.name, n: spot.n }), note: t.entry.name, line: spotWords(spot), href: stepHref(t.game, place, step!) };
}

async function blockThing(game: string, id: string): Promise<Thing | null> {
  const spot = await blockSpot(game, id);
  if (!spot) return null;
  const { page, block } = spot;
  return { kind: 'block', game, key: blockThread(id), title: block.title, page, block, entry: null, draftId: null, href: blockHref(game, { page: page.id, block: id }) };
}

/** Many entries of one game at once, by card ("Yours" on the forum home). */
export const findCards = async (game: string, ids: string[]): Promise<Thing[]> => (await entriesBy(game, 'id', ids)).map((e) => entryThing(game, e));

/** An update: one gone live that the page on screen has loaded, else from the database, those asked for in the same moment together. */
const updateRow = gather(async (ids) => new Map(rows(await database().from('drafts').select('id, game_id, card_id, block_key, title, action, status, base_revision_id').in('id', ids)).map((r) => [r.id as string, r])));
async function findUpdate(game: string, id: string): Promise<OfferedDraft | null> {
  const here = await (await offered(game))?.shipped(id);
  if (here) return here;
  const d = await updateRow(id);
  return d && d.game_id === game ? { id, cardId: (d.card_id as string) ?? null, blockKey: d.block_key as string, title: d.title as string, action: (d.action as string) ?? undefined, status: d.status as string, baseRevision: (d.base_revision_id as number) ?? null } : null;
}

/** `after`: what's asked about came after this version of the entry (null: any), so an older copy of it won't do. */
async function readByKey(game: string, whole: ThreadKey, after?: number | null): Promise<Thing | null> {
  const { key: base, step } = splitStep(whole), key = base as ThreadKey;
  if (step !== undefined) return atStep(await readByKey(game, key), step);
  const cut = key.indexOf(':'), kind = key.slice(0, cut), id = key.slice(cut + 1);
  if (kind === 'block') return blockThing(game, id);
  if (kind === 'map') {
    // Someone's own map, while it's shared (docs/blocks/world.md, "My map").
    const { data, error } = await database().rpc('shared_map', { p_map: id });
    if (error) throw new Error(error.message);
    const m = data as SharedAnswer | null;
    return m && m.game === game ? { kind: 'map', game, key, title: mapTitle(m.maker), page: null, block: null, entry: null, draftId: null, href: sharedMapPath(game, m.id),
      note: `Map · ${pinCount(Array.isArray(m.pins) ? m.pins.length : 0)}` } : null;
  }
  if (kind === 'sheet') {
    // Someone's own sheet, while it's shared (docs/blocks/planner.md, "Sheets").
    const { data, error } = await database().rpc('shared_sheet', { p_id: id });
    if (error) throw new Error(error.message);
    const s = data as SheetAnswer | null;
    return s && s.game === game ? { kind: 'sheet', game, key, title: s.title, page: null, block: null, entry: null, draftId: null, href: sharedSheetPath(game, s.id),
      note: `${s.maker}’s sheet · ${rowCount(readSheet(s.title, s.sheet).rows.length)}` } : null;
  }
  const here = kind === 'card' || kind === 'entry' ? (await offered(game))?.entry(key, after) : null;
  if (here) return entryThing(game, here);
  if (kind === 'card') { const [e] = await entriesBy(game, 'id', [id]); return e ? entryThing(game, e) : null; }
  if (kind === 'entry') {
    const [b, slug] = id.split('.');
    const e = (await entriesBy(game, 'slug', [slug])).find((x) => x.block.id === b);
    return e ? entryThing(game, e) : null;
  }
  if (kind !== 'draft') return null;
  const d = await findUpdate(game, id);
  if (!d || d.status === 'removed') return null;
  // A published entry's chat moved to its card, and a setup's is its Block's.
  const home = draftThread(d);
  if (home !== key) return readByKey(game, home, d.status === 'stable' ? d.baseRevision : undefined);
  const block = d.action === 'edit' || !d.action ? await blockThing(game, d.blockKey) : null;
  return { kind: 'draft', game, key, title: d.title, page: block?.page ?? null, block: block?.block ?? null, entry: null, draftId: id, href: draftHref(game, id) };
}

/** As resolveItem and findItem read an address (src/data/pages/links.ts): a Block, else an entry, on that Page, else
 *  wherever it has moved to. */
async function readByPath({ step, ...at }: VillagePath): Promise<Thing | null> {
  if (step) return atStep(await readByPath(at), step);
  const { game, item } = at;
  if (!item.includes('.')) {
    const block = await blockThing(game, item);
    if (block?.page?.id === at.page) return block;
    if (at.hash) {
      // "#guides-first-steps": the Block, a dash, then the entry.
      const blocks = (await shapeOf(game)).flatMap((p) => p.blocks).filter((b) => item.startsWith(`${b.id}-`));
      for (const b of blocks) {
        const t = await readByKey(game, `entry:${b.id}.${item.slice(b.id.length + 1)}`);
        if (t) return t;
      }
      // Some other place on the page, not a thing of ours: it stays an ordinary link.
      throw new Error('not a thing');
    }
    const found = await entriesBy(game, 'slug', [item]);
    const e = found.find((x) => x.page.id === at.page) ?? found[0];
    return e ? entryThing(game, e) : block;
  }
  return readByKey(game, `entry:${item}`);
}

export const refKey = (r: ThingRef) => ('key' in r ? `${r.game}|${r.key}` : `${r.game}/${r.page}/${r.hash ? '#' : ''}${r.item}${r.step ? `~${r.step}` : ''}`);
export const findThing = (r: ThingRef): Promise<Thing | null> => once(`thing:${refKey(r)}`, async () => {
  const t = await ('key' in r ? readByKey(r.game, r.key) : readByPath(r));
  if (t) seen.set(refKey(r), t);
  return t;
});
const seen = new Map<string, Thing>();
/** One already looked up on this page, for its name in a line of words. */
export const knownThing = (r: ThingRef) => seen.get(refKey(r));

/** The names # tags show in a line of plain words (a post's preview, a chat's latest words). Kept as long as the page. */
const names = new Map<string, string>();
export const refLabel = (r: Ref) => names.get(refKey({ game: r.game, key: r.key as ThreadKey })) ?? 'a thing';
/** Names that came with what was read (a forum's list, Yours), so nobody asks for them. */
export function learnNames(list: CameName[]) {
  for (const c of list) if (c.name) names.set(`${c.game}|card:${c.card}`, c.spoiler ? 'a spoiler' : c.name);
}
const cardName = gather(async (ids) => new Map(rows(await database().from('card_pointers').select('card:cards!inner(id, game_id), revision:card_revisions(name:content->>name, spoiler:content->spoiler)').eq('channel', 'stable').in('card_id', ids))
  .map((r) => [(r.card as Row).id as string, r])));
/** Reads the names these words need: a game's entries together, by name only; the rest one by one. One that can't be read
 *  stays "a thing". */
export async function nameRefs(bodies: string[]): Promise<void> {
  const want = new Map(bodies.flatMap(refsIn).map((r) => [refKey({ game: r.game, key: r.key as ThreadKey }), r]));
  for (const k of names.keys()) want.delete(k);
  const say = (k: string, title: string, spoiler: boolean) => names.set(k, spoiler ? 'a spoiler' : title);
  for (const [k, r] of want) {
    const here = (await offered(r.game))?.entry(r.key);
    if (here) { say(k, here.entry.name, Boolean(here.entry.spoiler)); want.delete(k); }
  }
  const plain = (r: Ref) => r.key.startsWith('card:') && !r.key.includes('~');
  await Promise.all([
    ...[...want.values()].filter(plain).map(async (ref) => {
      const r = await cardName(ref.key.slice(5));
      if (r) { const c = r.card as Row, v = r.revision as Row | null; if (v?.name) say(`${c.game_id}|card:${c.id}`, v.name as string, Boolean(v.spoiler)); }
    }),
    ...[...want].filter(([, r]) => !plain(r)).map(async ([k, r]) => {
      const t = await findThing({ game: r.game, key: r.key as ThreadKey });
      if (t) say(k, t.title, Boolean(t.entry?.spoiler));
    }),
  ].map((p) => p.catch(() => {})));
}

// Messages -------------------------------------------------------------------------------------------------------------

export interface FoundMessage {
  id: number; place: Place;
  /** Its chat, or null for a game's main chat. */
  key: ThreadKey | null;
  author: Person;
  /** Its first line, in plain words. */
  line: string;
  /** What its chat is about: the last part of its path. */
  chat: string;
  /** It's about a spoiler entry, so `chat` doesn't name it. */
  hidden: boolean;
  topic: { key: string; name: string } | null;
  /** Its chat, opened at it. */
  href: string;
  /** Hidden or taken back: only found when asked for, and only by those who may still read it. */
  removed: boolean;
}

/** The first line of a message as plain words: "Spoiler" when hidden, and a link to our own site isn't words. */
export function firstLine(m: { body: string; spoiler: boolean; pictures?: number }, person: (id: string) => string = () => 'someone'): string {
  if (m.spoiler) return 'Spoiler';
  const words = withoutOwnLinks(plainRefs(m.body, refLabel, person), ownHosts());
  return words.split('\n')[0].trim() || (m.pictures ? 'A picture' : m.body.trim() ? 'A link' : '');
}

const MESSAGE_ROW = 'id, body, spoiler, scope, game_id, thread_key, linked_draft_id, attachments, removed_at, author_id, topic:chat_topics(key, name), author:profiles!chat_messages_author_id_fkey(*)';
/** Messages by number, those asked for in the same moment together. */
const messageRow = (hidden: boolean) => gather(async (ids) => {
  const q = database().from('chat_messages').select(MESSAGE_ROW).in('id', ids);
  return new Map(rows(await (hidden ? q : q.is('removed_at', null))).map((r) => [String(r.id), r]));
}, isNumber);
const shownMessage = messageRow(false), anyMessage = messageRow(true);

/** One message and where its chat is now, or null once it's removed (or isn't anywhere a chat opens). `hidden`: a removed
 *  one too, for the moderators the database still shows it to. */
export const findMessage = (id: number, hidden = false): Promise<FoundMessage | null> => once(`message:${id}${hidden ? ':hidden' : ''}`, async () => {
  const read = (n: number) => (hidden ? anyMessage : shownMessage)(String(n));
  const m = await read(id);
  const place = m && placeOf(m.scope as string, (m.game_id as string) ?? null);
  if (!m || !place) return null;
  let key = (m.thread_key as string) ?? (m.linked_draft_id ? `draft:${m.linked_draft_id}` : null);
  let chat = 'Workshop chat', secret = false, topic = (m.topic as FoundMessage['topic']) ?? null;
  if (isPostThread(key)) {
    const root = key === `post:${id}` ? m : await read(Number(key.slice(5)));
    chat = root ? splitPost(root.body as string).title : 'A removed post';
    topic = (root?.topic as FoundMessage['topic']) ?? null;
  } else if (key && place.scope === 'game') {
    const thing = await findThing({ game: place.game, key });
    key = thing?.key ?? key;
    // A spoiler entry's name is what's hidden, here as on its own card.
    secret = Boolean(thing?.entry?.spoiler);
    chat = secret ? 'A spoiler entry' : thing?.title ?? 'Something no longer here';
  } else if (place.scope !== 'game') return null;
  if (!m.spoiler) await nameRefs([m.body as string]);
  const a = m.author as Row | null, username = (a?.username as string) ?? 'villager';
  return {
    id, place, key, chat, hidden: secret, topic, removed: Boolean(m.removed_at), author: { id: m.author_id as string, username, name: (a?.display_name as string) || username, avatarUrl: avatarOf(a) },
    line: firstLine({ body: m.body as string, spoiler: Boolean(m.spoiler), pictures: Array.isArray(m.attachments) ? m.attachments.length : 0 }),
    href: forumHref(place, { chat: key ?? MAIN_CHAT, msg: id }),
  };
});

/** Where a message is, as its card says it: "Village talk › Bugs › The map jumps". */
export const messagePlace = (m: FoundMessage, gameName: string | null) =>
  crumbs(m.place, gameName, m.topic, { key: m.key ?? MAIN_CHAT, title: m.chat }).slice(1).map((c) => c.label).join(' › ');

// People ---------------------------------------------------------------------------------------------------------------

const personRow = gather(async (ids) => new Map(rows(await database().from('profiles').select('*').in('id', ids)).map((r) => [r.id as string, r])));
/** One person as they're named now: as the page on screen has them, else from the database. */
const findPerson = (id: string): Promise<Person | null> => once(`person:${id}`, async () => {
  const here = (await (offer && await offered(offer.game))?.talk)?.people.find((p) => p.id === id);
  if (here) return here;
  const r = await personRow(id);
  return r ? { id, username: r.username as string, name: (r.display_name as string) || (r.username as string), avatarUrl: avatarOf(r) } : null;
});
/** These people, in this order; anyone who's gone is left out. */
export const findPeople = async (ids: string[]): Promise<Person[]> => (await Promise.all(ids.map(findPerson))).filter((p): p is Person => Boolean(p));

// In a component -------------------------------------------------------------------------------------------------------

export type Looked<T> = { state: 'loading'; data: null } | { state: 'gone'; data: null } | { state: 'offline'; data: null } | { state: 'ready'; data: T };

function useLooked<T>(key: string | null, read: () => Promise<T | null>, now: () => T | undefined): Looked<T> {
  const [got, setGot] = useState<{ key: string | null; is: Looked<T> }>({ key: null, is: { state: 'loading', data: null } });
  useEffect(() => {
    if (key === null) return;
    let gone = false;
    read().then((data) => { if (!gone) setGot({ key, is: data ? { state: 'ready', data } : { state: 'gone', data: null } }); },
      () => { if (!gone) setGot({ key, is: { state: 'offline', data: null } }); });
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key says what's read
  }, [key]);
  if (key === null) return { state: 'loading', data: null };
  if (got.key === key) return got.is;
  const data = now();
  return data ? { state: 'ready', data } : { state: 'loading', data: null };
}
export const useThing = (r: ThingRef | null) => useLooked(r && refKey(r), () => findThing(r!), () => had<Thing>(`thing:${refKey(r!)}`));
export const useMessage = (id: number | null, hidden = false) => useLooked(id === null ? null : `${id}${hidden}`, () => findMessage(id!, hidden), () => had<FoundMessage>(`message:${id}${hidden ? ':hidden' : ''}`));
export const usePeopleNamed = (ids: string[]) => useLooked(ids.length ? ids.join() : null, () => findPeople(ids), () => {
  const all = ids.map((id) => had<Person>(`person:${id}`));
  return all.every(Boolean) ? (all as Person[]) : undefined;
});
