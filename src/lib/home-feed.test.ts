// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chatOrder, chatPicks, FEED, feedAfter, feedCandidates, feedPager, homeBuilds, homeChat, messagesShown, talking, withChats } from './home-feed.ts';

const now = Date.parse('2026-12-24T12:00:00Z');
const ago = (h: number) => new Date(now - h * 3600000).toISOString();
const SEED = '5eed0000-0000-4000-8000-000000000001';
const thread = (id: number, game: string, h: number, replies = 0, more = {}) => ({ id, title: `Post ${id}`, author: { id: 'someone' }, place: { scope: 'game', game }, lastAt: ago(h), replies, reactions: 0, ...more });
const build = (id: string, game: string, h: number, page = id) => ({ id, game, page, at: ago(h) });
const ids = (list: { id: number | string }[]) => list.map((r) => r.id);
const games = ['a', 'b'], DAY = 24;
const many = <T>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i));

test('the busiest leads, whichever game it is in, then your games first, and then it goes on', () => {
  assert.deepEqual(ids(homeChat([thread(1, 'a', 1, 9), thread(2, 'b', 5), thread(3, 'a', 1, 20)], [], ['b'], games, now).rows), [3, 2, 1]);
  const full = homeChat(many(20, (i) => thread(i, 'a', i + 1)), [], [], games, now);
  assert.equal(full.rows.length, 20);
  assert.equal(full.quiet, false);
});

test('after the first ones: your games’ recent talk, then everyone’s, the newest first, and never a spoiler', () => {
  const first = many(FEED.rows, (i) => thread(100 + i, 'b', 1, 50));
  const list = [...first, thread(1, 'a', 30), thread(2, 'b', 20), thread(3, 'a', 40), thread(4, 'a', 20 * DAY), thread(5, 'b', 15 * DAY), thread(6, 'b', 10, 0, { spoiler: true })];
  assert.deepEqual(ids(homeChat(list, [], [], games, now).rows.slice(FEED.rows)), [2, 1, 3, 5, 4]);
  const yours = homeChat([...list, ...many(FEED.rows, (i) => thread(200 + i, 'a', 2, 60))], [], ['a'], games, now).rows.slice(FEED.rows);
  assert.deepEqual(ids(yours).filter((id) => Number(id) < 100), [1, 3, 2, 5, 4]);
});

test('signed out, asking for a part at a time shows what the whole list would, each once', async () => {
  let seed = 11;
  const rnd = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const all = ['a', 'b', 'c'];
  for (let round = 0; round < 60; round++) {
    const threads = many(rnd(120), (i) => thread(i, all[rnd(3)], rnd(3) ? rnd(300) : rnd(3000), rnd(5), { spoiler: !rnd(9) })), had = feedCandidates(threads, [], all, now);
    for (const yours of [[], ['b'], ['c', 'a']]) {
      const first = homeChat(had, [], yours, all, now).rows, drawn = first.slice(0, FEED.rows), asked: string[] = [];
      const next = feedPager(first, yours, ids(drawn) as number[], async ({ game, page }) => { asked.push(`${game} ${page}`); return feedAfter(threads, [], all, game, now).slice((page - 1) * FEED.rows, page * FEED.rows); }, now);
      const got = [...drawn];
      for (let over = false, n = 0; !over; n++) { assert.ok(n < 40); const came = await next(); assert.ok(came.over || came.rows.length === FEED.rows); got.push(...came.rows); over = came.over; }
      assert.equal(new Set(asked).size, asked.length);
      assert.deepEqual(ids(got).map(Number).sort((x, y) => x - y), ids(homeChat(threads, [], yours, all, now).rows).map(Number).sort((x, y) => x - y));
      assert.deepEqual(got.map((t) => t.lastAt), homeChat(threads, [], yours, all, now).rows.map((t) => t.lastAt));
    }
  }
});

test('a part that can’t be had is asked for again, and nothing is skipped', async () => {
  const list = many(20, (i) => thread(i, 'a', i + 1));
  let down = true;
  const next = feedPager([], [], [], async ({ page }) => { if (down) throw new Error('offline'); return list.slice((page - 1) * FEED.rows, page * FEED.rows); }, now);
  await assert.rejects(next());
  down = false;
  assert.deepEqual(ids((await next()).rows), [0, 1, 2, 3, 4, 5, 6, 7]);
  down = true;
  await assert.rejects(next());
  down = false;
  assert.deepEqual(ids((await next()).rows), [8, 9, 10, 11, 12, 13, 14, 15]);
  assert.deepEqual([ids((await next()).rows), (await next()).rows.length], [[16, 17, 18, 19], 0]);
});

test('entries’ chats: the second of every four, never without a post, and no more than there’s room for', () => {
  const mix = (posts: number, chats: number) => withChats(many(posts, () => 'p'), many(chats, () => 'C')).join('');
  assert.deepEqual([mix(0, 3), mix(1, 3), mix(3, 3), mix(4, 3), mix(9, 9), mix(5, 0)], ['', 'pC', 'pCpp', 'pCpppC', 'pCpppCpppCpp', 'ppppp']);
  for (let n = 0; n < 40; n++) assert.ok(!/C..?C|CC/.test(mix(n, 20)));
});
test('which of them: one from each game before a second from any, twelve at most, never made up or unlisted; your games first', () => {
  const busy = many(30, (i) => thread(i, 'a', 1 + i / 100)), list = [...busy, thread(50, 'b', 90), thread(51, 'b', 95), thread(52, 'c', 0), thread(53, 'b', 0, 0, { author: { id: SEED } })];
  const picked = chatPicks(list, games);
  assert.equal(picked.length, FEED.chats);
  assert.deepEqual(ids(picked).slice(0, 4), [0, 50, 1, 51]);
  assert.deepEqual([ids(chatOrder(picked, [])).slice(0, 2), ids(chatOrder(picked, ['b'])).slice(0, 3)], [[0, 1], [50, 51, 0]]);
});
test('handed out a part at a time, they keep to the same places as in the whole list, each once', async () => {
  for (const [n, c] of [[3, 2], [6, 2], [7, 12], [9, 1], [25, 12], [90, 12]]) {
    const posts = many(n, (i) => thread(i, 'a', i + 1)), chats = many(c, (i) => thread(1000 + i, 'b', i)), whole = withChats(homeChat(posts, [], [], games, now).rows, chats);
    const first = whole.slice(0, FEED.rows), next = feedPager(homeChat(posts, [], [], games, now).rows, [], ids(first) as number[], undefined, now, chats.filter((x) => !first.includes(x))), got = [...first];
    for (let over = false, k = 0; !over; k++) { assert.ok(k < 40); const came = await next(); got.push(...came.rows); over = came.over; }
    assert.deepEqual(ids(got), ids(whole), `${n} posts, ${c} chats`);
  }
});

test('unlisted games and the site forum are left out', () => {
  assert.deepEqual(homeChat([thread(1, 'c', 0, 9), thread(2, 'a', 0, 9, { place: { scope: 'site' } })], [], [], games, now).rows, []);
});

test('a quiet site fills up: older talk, then starters, then the seed, real talk always first', () => {
  const seed = many(9, (i) => thread(100 + i, 'a', 1, 50, { author: { id: SEED } }));
  const { rows, quiet } = homeChat([...seed, thread(1, 'a', 30 * DAY), thread(3, 'b', 200), thread(9, 'b', 20 * DAY)], [9], [], games, now);
  assert.deepEqual(ids(rows).slice(0, 3), [3, 1, 9]);
  assert.equal(rows.length, FEED.quiet);
  assert.ok(rows[3].author.id === SEED);
  assert.equal(quiet, true);
  // With enough real talk, older or not, neither starters nor seed show.
  const busy = homeChat([...seed, ...many(5, (i) => thread(i, 'a', 30 * DAY)), thread(9, 'b', 1)], [9], [], games, now);
  assert.deepEqual([ids(busy.rows).sort(), busy.quiet], [[0, 1, 2, 3, 4], false]);
  assert.deepEqual(homeChat([], [], [], games, now), { rows: [], quiet: true });
});

test('starters: a different question from each game, three at most; one with a reply is a conversation like any other', () => {
  const starter = (id: number, game: string, title: string, replies = 0) => thread(id, game, 5, replies, { title });
  const list = [starter(1, 'a', 'Story'), starter(2, 'a', 'Builds'), starter(3, 'a', 'Help'), starter(4, 'b', 'Story'), starter(5, 'b', 'Builds'), starter(6, 'b', 'Help')];
  const { rows } = homeChat(list, [1, 2, 3, 4, 5, 6], [], games, now);
  assert.equal(rows.length, FEED.starters);
  assert.equal(new Set(rows.map((r) => r.title)).size, 3);
  assert.deepEqual(rows.slice(0, 2).map((r) => r.place.game), ['a', 'b']);
  assert.equal(homeChat(list, [1, 2, 3, 4, 5, 6], ['b'], games, now).rows[0].place.game, 'b');
  const answered = homeChat([...list.slice(1), starter(1, 'a', 'Story', 1)], [1, 2, 3, 4, 5, 6], ['b'], games, now).rows;
  assert.equal(answered[0].id, 1);
});

test('builds are fewer than the conversations, your games first, and one busy Page isn’t all of them', () => {
  const builds = many(20, (i) => build(`b${i}`, 'a', i));
  assert.deepEqual([0, 1, 2, 3, 5, 8].map((n) => homeBuilds(builds, [], games, n).length), [2, 1, 1, 2, 4, 4]);
  const batch = [build('1', 'a', 1, 'Items'), build('2', 'a', 2, 'Items'), build('3', 'a', 3, 'World'), build('4', 'b', 4, 'Items'), build('5', 'c', 0)];
  assert.deepEqual(ids(homeBuilds(batch, [], games, 8)), ['1', '3', '4', '2']);
  assert.deepEqual(ids(homeBuilds(batch, ['b'], games, 8)), ['4', '1', '3', '2']);
});

test('who is talking: two people or more in the last day, the latest first, each once', () => {
  const said = (...list: [string, number][]) => list.map(([id, h]) => ({ author: { id }, createdAt: ago(h) }));
  const who = (...list: [string, number][]) => talking(said(...list), now).map((p) => p.id);
  assert.deepEqual(who(['ana', 5], ['ben', 1], ['ana', 0.5], ['cy', 23]), ['ana', 'ben', 'cy']);
  // One person answering themselves isn't a conversation, nor is yesterday's.
  assert.deepEqual(who(['ana', 5], ['ana', 1]), []);
  assert.deepEqual(who(['ana', 1], ['ben', 25]), []);
});

test('the one that leads shows five messages, one being talked in three, a calm one two', () => {
  assert.deepEqual([messagesShown(true, 0), messagesShown(false, 2), messagesShown(false, 0)], [5, 3, 2]);
});
