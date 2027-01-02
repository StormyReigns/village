// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import { THREAD_MAX } from './early-chat.ts';
import { entryChatAsked, frontPart, frontPath, readEntryChats, readFeed, trimFeed, type EntryChat } from './front.ts';
import { FEED, feedCandidates, homeChat } from './home-feed.ts';

const now = Date.parse('2027-01-01T12:00:00Z'), ago = (h: number) => new Date(now - h * 3600000).toISOString();
const row = (id: number, h: number, by: string, more = {}) => ({ id, thread_key: 'post:1', created_at: ago(h), author_id: by, author: { username: by, bio: 'long' }, body: `m${id}`, kind: 'chat', spoiler: false, attachments: [], poll: null, votes: [], ...more });

test('a chat is cut to its post, the latest replies and who spoke lately, and a person to their name and picture', () => {
  const rows = [...Array.from({ length: 9 }, (_, i) => row(20 - i, 1 + i / 10, 'a')), row(5, 20, 'b'), row(4, 30, 'c'), row(1, 90, 'd')];
  const kept = trimFeed(rows, now);
  assert.deepEqual(kept.map((r) => r.id), [20, 19, 18, 17, 16, 5, 1]);
  assert.deepEqual(kept[0].author, { username: 'a', display_name: undefined, avatar_url: undefined });
});
test('a spoiler’s words never go along, and it takes no reply’s place', () => {
  const kept = trimFeed([row(9, 1, 'x', { spoiler: true, body: 'the king dies', attachments: [{ path: 'p' }], votes: [{}] }), ...Array.from({ length: 5 }, (_, i) => row(8 - i, 2, 'a')), row(1, 9, 'b')], now);
  assert.equal(kept.length, 7);
  assert.ok(!JSON.stringify(kept).includes('king'));
  assert.deepEqual([kept[0].attachments, kept[0].votes], [[], []]);
});
/** One of the parts readFeed asks for with "or": a list of chats, or a game's chats from a message on. */
const names = '((?:"(?:\\\\.|[^"\\\\])*",?)+)', parts = new RegExp('and\\(game_id\\.eq\\.([^,]+),id\\.gte\\.(\\d+),thread_key\\.in\\.\\(' + names + '\\)\\)|thread_key\\.in\\.\\(' + names + '\\)', 'g');
const fits = (r: ReturnType<typeof row>, or: string) => [...or.matchAll(parts)]
  .some(([, game, from, keys, posts]) => (JSON.parse(`[${posts ?? keys}]`) as string[]).includes(r.thread_key) && (!game || ((r as unknown as { game_id: string }).game_id === game && r.id >= Number(from))));
/** As much of the database as readFeed asks: these messages, by chat or by number. */
const holding = (all: ReturnType<typeof row>[]) => {
  const ask = (rows: typeof all): object => ({ or: (s: string) => ask(rows.filter((r) => fits(r, s))), select: () => ask(rows), is: () => ask(rows), order: () => ask([...rows].sort((a, b) => b.id - a.id)), limit: async (n: number) => ({ data: rows.slice(0, n), error: null }),
    in: (by: 'thread_key' | 'id', of: unknown[]) => { const some = rows.filter((r) => of.includes(r[by])); return Object.assign(Promise.resolve({ data: some, error: null }), ask(some)); } });
  return { from: () => ask(all) } as unknown as SupabaseClient;
};
test('an entry’s chat is read from its poll or picture on, under every name it has, and as one chat', async () => {
  const at = (id: number, thread_key: string | null, game_id = 'g') => row(id, 90 - id, 'a', { thread_key, game_id }) as ReturnType<typeof row>;
  const chat = { id: 5, card: 'x', game_id: 'g', keys: ['card:x', 'draft:y'] } as EntryChat;
  const db = holding([at(1, 'post:1'), at(2, 'post:1'), at(3, 'card:x'), at(5, 'draft:y'), at(6, 'card:x'), at(7, 'card:z'), at(8, 'draft:y'), at(9, 'card:x', 'other')]);
  const got = await readFeed(db, [{ thread: 'post:1', id: 1 }, entryChatAsked(chat)]);
  assert.deepEqual(got.map((r) => [r.id, r.thread_key, r.root]), [[8, 'card:x', false], [6, 'card:x', false], [5, 'card:x', true], [2, 'post:1', undefined], [1, 'post:1', undefined]]);
  // Its picture is kept whatever was said after it, as a post is.
  const many = trimFeed([...Array.from({ length: 9 }, (_, i) => row(30 - i, 50, 'a', { thread_key: 'card:x', root: false })), row(5, 80, 'b', { thread_key: 'card:x', root: true })], now);
  assert.deepEqual(many.map((r) => r.id), [30, 29, 28, 27, 26, 5]);
  // From before chats had names: found by its number.
  const old = await readFeed(holding([at(5, null), at(6, 'card:x')]), [entryChatAsked({ ...chat, keys: ['card:x'] })]);
  assert.deepEqual(old.map((r) => [r.id, r.thread_key, r.root]), [[6, 'card:x', false], [5, 'card:x', true]]);
});
test('what’s sent from another game under the entry’s name, or was said before its picture, takes no reply’s place', async () => {
  const at = (id: number, thread_key: string, game_id = 'g') => row(id, 1, 'a', { thread_key, game_id }) as ReturnType<typeof row>;
  const chat = { id: 1000, card: 'x', game_id: 'g', keys: ['card:x'] } as EntryChat, other = Array.from({ length: THREAD_MAX + 50 }, (_, i) => at(5000 + i, 'card:x', 'other')), early = Array.from({ length: THREAD_MAX }, (_, i) => at(100 + i, 'card:x'));
  const db = holding([at(1, 'post:1'), at(2, 'post:1'), at(1000, 'card:x'), at(1001, 'card:x'), ...other, ...early]);
  assert.deepEqual((await readFeed(db, [{ thread: 'post:1', id: 1 }, entryChatAsked(chat)])).map((r) => r.id), [1001, 1000, 2, 1]);
  assert.deepEqual((await readFeed(db, [entryChatAsked(chat)])).map((r) => r.id), [1001, 1000]);
  assert.deepEqual((await readFeed(db, [{ thread: 'post:1', id: 1 }])).map((r) => r.id), [2, 1]);
});
test('a comma, a bracket or a quote in a chat’s name is part of the name', async () => {
  const odd = 'entry:items.Sword, (Old) "x" \\', at = (id: number, thread_key: string) => row(id, 1, 'a', { thread_key, game_id: 'g' }) as ReturnType<typeof row>;
  const got = await readFeed(holding([at(1, 'post:1'), at(5, 'card:x'), at(6, odd), at(7, 'Sword')]), [{ thread: 'post:1', id: 1 }, entryChatAsked({ id: 5, card: 'x', game_id: 'g', keys: [odd, 'card:x'] } as EntryChat)]);
  assert.deepEqual(got.map((r) => r.id), [6, 5, 1]);
});
test('before the database has the function there are no such chats, and any other trouble is trouble', async () => {
  const saying = (error: unknown) => ({ rpc: async () => ({ data: null, error }) }) as unknown as SupabaseClient;
  assert.deepEqual(await readEntryChats(saying({ code: 'PGRST202' })), []);
  await assert.rejects(readEntryChats(saying({ code: '57014' })));
});
test('whichever games are yours, your feed starts the same from the candidates as from every post', () => {
  const games = ['a', 'b', 'c', 'd'];
  let seed = 7;
  const rnd = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let round = 0; round < 300; round++) {
    const threads = Array.from({ length: rnd(40) }, (_, i) => ({ id: i, title: `T${rnd(6)}`, author: { id: rnd(9) ? 'x' : '5eed0000-0000-4000-8000-000000000001' }, place: { scope: 'game', game: games[rnd(4)] }, lastAt: ago(rnd(3) ? rnd(200) : rnd(3000)), replies: rnd(3) ? rnd(8) : 0, reactions: rnd(4) }));
    const pins = threads.filter(() => !rnd(5)).map((t) => t.id), some = feedCandidates(threads, pins, games, now);
    for (let m = 0; m < 16; m++) {
      const yours = games.filter((_, i) => m & (1 << i));
      const [a, b] = [some, threads].map((list) => homeChat(list, pins, yours, games, now));
      assert.deepEqual([a.rows.slice(0, FEED.rows), a.quiet], [b.rows.slice(0, FEED.rows), b.quiet]);
    }
  }
});
test('a part of the list has one address, and any other way to write it is refused', () => {
  const at = (p?: Parameters<typeof frontPath>[0]) => frontPart(frontPath(p).slice('/api/asked/front'.length));
  assert.equal(at(), undefined);
  assert.deepEqual([at({ page: 3 }), at({ game: 'a', page: 1 })], [{ game: undefined, page: 3 }, { game: 'a', page: 1 }]);
  for (const bad of ['?page=0', '?page=51', '?page=1.5', '?page=01', '?page=1&page=1', '?page=1&game=a', '?game=a', '?page=1&x=1', '?', '?game=&page=1']) assert.ok(frontPart(bad) === null, bad);
});
