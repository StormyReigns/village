// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FEED, homeBuilds, homeChat, shownReplies } from './home-feed.ts';
import { homeHref, homeRewrites } from './home-switch.ts';

const now = Date.parse('2026-12-24T12:00:00Z');
const ago = (h: number) => new Date(now - h * 3600000).toISOString();
const SEED = '5eed0000-0000-4000-8000-000000000001';
const thread = (id: number, game: string, h: number, replies = 0, more = {}) => ({ id, title: `Post ${id}`, author: { id: 'someone' }, place: { scope: 'game', game }, lastAt: ago(h), replies, reactions: 0, ...more });
const build = (id: string, game: string, h: number, page = id) => ({ id, game, page, at: ago(h) });
const ids = (list: { id: number | string }[]) => list.map((r) => r.id);
const games = ['a', 'b'], DAY = 24;
const many = <T>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i));

test('the busiest conversations lead, your games first, eight at most', () => {
  assert.deepEqual(ids(homeChat([thread(1, 'a', 1, 9), thread(2, 'b', 5), thread(3, 'a', 1, 20)], [], ['b'], games, now).rows), [2, 3, 1]);
  const full = homeChat(many(20, (i) => thread(i, 'a', i + 1)), [], [], games, now);
  assert.equal(full.rows.length, FEED.rows);
  assert.equal(full.quiet, false);
});

test('unlisted games and the site forum are left out', () => {
  assert.deepEqual(homeChat([thread(1, 'c', 0, 9), thread(2, 'a', 0, 9, { place: { scope: 'site' } })], [], [], games, now).rows, []);
});

test('a quiet site fills up: older talk, then starters, then the seed, real talk always first', () => {
  const seed = many(9, (i) => thread(100 + i, 'a', 1, 50, { author: { id: SEED } }));
  const { rows, quiet } = homeChat([...seed, thread(1, 'a', 30 * DAY), thread(2, 'a', 40 * DAY, 3), thread(3, 'b', 200), thread(9, 'b', 20 * DAY)], [9], [], games, now);
  assert.deepEqual(ids(rows).slice(0, 4), [3, 1, 2, 9]);
  assert.equal(rows.length, FEED.quiet);
  assert.ok(rows[4].author.id === SEED);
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

test('a post shows its most liked reply and its newest, in the order they were said', () => {
  const r = (id: number, reactions = 0) => ({ id, reactions });
  const said = (list: { id: number; reactions: number }[]) => shownReplies(list).map((x) => [x.reply.id, x.top]);
  assert.deepEqual(said([r(1), r(2, 5), r(3, 1), r(4)]), [[2, true], [4, false]]);
  assert.deepEqual(said([r(1), r(2), r(3)]), [[2, false], [3, false]]);
  assert.deepEqual(said([r(1, 1), r(2, 3)]), [[1, false], [2, true]]);
  assert.deepEqual(said([]), []);
});

test('the switch: the standard home has the plain address, and the rewrites follow it', () => {
  assert.deepEqual([homeHref('old', 'old'), homeHref('new', 'old'), homeHref('old', 'new'), homeHref('new', 'new')], ['/', '/?home=new', '/?home=old', '/']);
  const [asked, chosen] = homeRewrites('old');
  assert.deepEqual(asked.has, [{ type: 'query', key: 'home', value: 'new' }]);
  assert.deepEqual(chosen.has, [{ type: 'cookie', key: 'village-home', value: 'new' }]);
  // Once swapped, everyone gets the new one unless they ask for the old.
  assert.equal(homeRewrites('new')[1].has, undefined);
  assert.equal(homeRewrites('new')[1].missing?.length, 2);
});
